use std::collections::VecDeque;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Event {
    pub onset: u64,
    pub emitted: u64,
    pub hz: Option<f32>,
    pub confidence: f32,
}

pub struct Detector {
    rate: usize,
    hop: usize,
    window: usize,
    ring: VecDeque<f32>,
    work: Vec<f32>,
    filtered: Vec<f32>,
    next: Option<u64>,
    count: usize,
    noise: f32,
    prev: f32,
    brightness: f32,
    onset: Option<u64>,
    stable: Vec<f32>,
    events: Vec<Event>,
    pub level: f32,
    pub clipped: bool,
}

impl Detector {
    pub fn new(rate: usize) -> Self {
        assert!((16000..=96000).contains(&rate));
        let window = (rate * 2048).div_ceil(48000);
        Self {
            rate,
            hop: rate / 125,
            window,
            ring: VecDeque::with_capacity(window),
            work: vec![0.; rate / 70 + 2],
            filtered: Vec::new(),
            next: None,
            count: 0,
            noise: 0.,
            prev: 0.,
            brightness: 0.,
            onset: None,
            stable: Vec::with_capacity(3),
            events: vec![],
            level: 0.,
            clipped: false,
        }
    }
    pub fn reset(&mut self) {
        *self = Self::new(self.rate);
    }
    pub fn noise(&self) -> f32 {
        self.noise.sqrt()
    }
    pub fn ready(&self) -> bool {
        self.count >= self.rate
    }
    fn append(&mut self, v: f32) {
        if self.ring.len() == self.window {
            self.ring.pop_front();
        }
        self.ring.push_back(v);
        self.count += 1;
    }
    /// Alternative to push for a dedicated tuning session. Sample the latest
    /// window at about 30 Hz, even when there has been no new attack.
    /// None means wait for more PCM, zero means no reliable guitar pitch.
    pub fn tune(&mut self, samples: &[f32]) -> Option<f32> {
        for &v in samples {
            self.append(v);
        }
        if self.count < self.rate / 30 || self.ring.len() < self.window {
            return None;
        }
        self.count %= self.rate / 30;
        let x = self.ring.make_contiguous();
        self.clipped = x.iter().any(|v| v.abs() >= 0.995);
        if self.clipped {
            return Some(0.);
        }

        // Suppress pick noise before decimating. Keep at least 16 kHz so
        // comparing several candidate periods stays cheap even at 96 kHz.
        let stride = self.rate / 16000;
        let rate = self.rate as f32 / stride as f32;
        let alpha = 1. - (-std::f32::consts::TAU * 600. / self.rate as f32).exp();
        let (mut a, mut b) = (x[0], x[0]);
        self.filtered.clear();
        for chunk in x.chunks_exact(stride) {
            for &sample in chunk {
                a += alpha * (sample - a);
                b += alpha * (a - b);
            }
            self.filtered.push(b);
        }
        // Discard the filter's first millisecond. Gate on the filtered
        // signal so a quiet string can still pass the periodicity check.
        let x = &self.filtered[(rate / 1000.) as usize..];
        let power = x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32;
        if power < 0.00000025 {
            return Some(0.);
        }
        let work = &mut self.work[..(rate / 70.) as usize + 2];
        Some(match yin(x, rate, work, true) {
            Some((hz, confidence)) if confidence >= 0.88 && hz <= 400. => hz,
            _ => 0.,
        })
    }
    /// Sample the rolling window without consuming attacks or resetting their clock.
    pub fn tracked_pitch(&mut self) -> Option<f32> {
        if self.ring.len() < self.window {
            return None;
        }
        let x = self.ring.make_contiguous();
        self.clipped = x.iter().any(|v| v.abs() >= 0.995);
        let power = x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32;
        if self.clipped || power < 0.000002 {
            return Some(0.);
        }
        Some(match yin(x, self.rate as f32, &mut self.work, false) {
            Some((hz, confidence)) if confidence >= 0.88 => hz,
            _ => 0.,
        })
    }
    pub fn push(&mut self, samples: &[f32], frame0: u64) {
        if self.next.is_some_and(|f| f != frame0) {
            self.reset();
        }
        for (i, &v) in samples.iter().enumerate() {
            self.append(v);
            if self.count.is_multiple_of(self.hop) {
                self.analyze(frame0 + i as u64);
            }
        }
        self.next = Some(frame0 + samples.len() as u64);
    }
    pub fn drain_events(&mut self) -> impl Iterator<Item = Event> + '_ {
        self.events.drain(..)
    }
    fn analyze(&mut self, end: u64) {
        let x = self.ring.make_contiguous();
        let tail = &x[x.len() - self.hop..];
        let power = tail.iter().map(|v| v * v).sum::<f32>() / self.hop as f32;
        let high = tail.windows(2).map(|v| (v[1] - v[0]).powi(2)).sum::<f32>() / self.hop as f32;
        self.level = power.sqrt();
        self.clipped = tail.iter().any(|v| v.abs() >= 0.995);
        let rise =
            power > self.prev * 3.5 || (power > self.prev * 1.6 && high > self.brightness * 6.);
        self.prev = power;
        self.brightness = high;
        if self.count <= self.rate {
            self.noise += (power - self.noise) / (self.count / self.hop) as f32;
            return;
        }
        let gate = (self.noise * 12.).max(0.000004);
        if power > gate
            && rise
            && self
                .onset
                .is_none_or(|o| end - o > (self.rate * 68 / 1000) as u64)
        {
            let first = tail
                .iter()
                .position(|v| v * v > gate.max(power * 0.15))
                .unwrap_or(0);
            let onset = end + 1 - (self.hop - first) as u64;
            self.onset = Some(onset);
            self.stable.clear();
            self.events.push(Event {
                onset,
                emitted: end,
                hz: None,
                confidence: 0.,
            });
        }
        let Some(onset) = self.onset else { return };
        let age = (end - onset) as usize;
        if age < self.window || age > self.rate / 4 || self.stable.len() == 3 {
            return;
        }
        if self.clipped || power < gate || x.iter().any(|v| v.abs() >= 0.995) {
            self.stable.clear();
            return;
        }
        let Some((hz, confidence)) = yin(x, self.rate as f32, &mut self.work, false) else {
            self.stable.clear();
            return;
        };
        if self.stable.iter().any(|f| (f / hz - 1.).abs() > 0.025) {
            self.stable.clear();
        }
        self.stable.push(hz);
        if self.stable.len() == 3 {
            self.stable.sort_by(f32::total_cmp);
            self.events.push(Event {
                onset,
                emitted: end,
                hz: Some(self.stable[1]),
                confidence,
            });
        }
    }
}

// Normalized difference with fixed comparison length across all lags.
fn yin(x: &[f32], rate: f32, d: &mut [f32], tuning: bool) -> Option<(f32, f32)> {
    let n = x.len() - d.len();
    let mut sum = 0.;
    let mut best = None;
    let mut last = d.len();
    d[0] = 1.;
    for lag in 1..d.len() {
        let diff = x[..n]
            .iter()
            .zip(&x[lag..])
            .map(|(a, b)| (a - b) * (a - b))
            .sum::<f32>();
        sum += diff;
        d[lag] = if sum > 0. {
            diff * lag as f32 / sum
        } else {
            1.
        };
        let k = lag - 1;
        if k > last {
            break;
        }
        if k < (rate / 1400.) as usize {
            continue;
        }
        let (a, b, c) = (d[k - 1], d[k], d[k + 1]);
        if b < 0.2 && b < a && b <= c {
            let offset = 0.5 * (a - c) / (a - 2. * b + c);
            let hz = rate / (k as f32 + offset);
            if !tuning {
                return Some((hz, 1. - b));
            }
            // Look for a stronger match at twice or three times the first
            // period. Going further can mistake ringing B3 + E4 for E2.
            if best.is_none() {
                // Allow 5% for a shifted or rounded first minimum.
                last = (k as f32 * 3.15).ceil() as usize;
            }
            // Compare the interpolated minima, not the nearest samples:
            // a multiple of a fractional period may land on an integer.
            let error = (b - 0.25 * (a - c) * offset).max(0.);
            if best.is_none_or(|(_, previous)| error < 0.5 * previous) {
                best = Some((hz, error));
                if error < 0.01 {
                    break;
                }
            }
        }
    }
    best.map(|(hz, error)| (hz, 1. - error))
}

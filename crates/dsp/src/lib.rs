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
        let power = x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32;
        if self.clipped || power < 0.000002 {
            return Some(0.);
        }
        Some(match yin(x, self.rate, &mut self.work) {
            Some((hz, confidence)) if confidence >= 0.88 && hz <= 400. => hz,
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
        let Some((hz, confidence)) = yin(x, self.rate, &mut self.work) else {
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
fn yin(x: &[f32], rate: usize, d: &mut [f32]) -> Option<(f32, f32)> {
    let n = x.len() - d.len();
    let mut sum = 0.;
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
        if k < rate / 1400 {
            continue;
        }
        let (a, b, c) = (d[k - 1], d[k], d[k + 1]);
        if b < 0.2 && b < a && b <= c {
            let offset = 0.5 * (a - c) / (a - 2. * b + c);
            return Some((rate as f32 / (k as f32 + offset), 1. - b));
        }
    }
    None
}

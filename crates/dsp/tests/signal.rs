use dsp::*;
fn run(rate: usize, chunk: usize, hz: f32, kind: &str) -> Vec<Event> {
    let mut detector = Detector::new(rate);
    let mut seed = 123u32;
    let pcm: Vec<_> = (0..rate * 2)
        .map(|i| {
            if i < rate {
                return 0.;
            }
            let t = (i % (rate / 2)) as f32 / rate as f32;
            let phase = t * hz * std::f32::consts::TAU;
            match kind {
                "noise" => {
                    seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
                    seed as f32 / u32::MAX as f32 - 0.5
                }
                "clip" => phase.sin().signum(),
                "pluck" => (phase.sin() + 0.35 * (2. * phase).sin()) * 0.5 * (-10. * t).exp(),
                _ => phase.sin() * 0.5,
            }
        })
        .collect();
    for (i, x) in pcm.chunks(chunk).enumerate() {
        detector.push(x, (i * chunk) as u64);
    }
    detector.drain_events().collect()
}
#[test]
fn signals() {
    for rate in [44100, 48000] {
        for hz in [82.41, 110., 196., 329.63, 440., 1000.] {
            let events = run(rate, 512, hz, "pluck");
            assert_eq!(events.len(), 4, "{rate} {hz} {events:?}");
            for pair in events.as_chunks::<2>().0 {
                assert_eq!(pair[0].onset, pair[1].onset);
                assert!(pair[0].hz.is_none());
                assert!((1200. * (pair[1].hz.unwrap() / hz).log2()).abs() < 10.);
            }
            for chunk in [127, 1024] {
                assert_eq!(events, run(rate, chunk, hz, "pluck"));
            }
            let pure = run(rate, 128, hz, "pure");
            assert_eq!(pure.len(), 2, "{pure:?}");
            assert!((1200. * (pure[1].hz.unwrap() / hz).log2()).abs() < 10.);
        }
        for kind in ["noise", "clip", "silence"] {
            assert!(
                run(rate, 512, if kind == "silence" { 0. } else { 220. }, kind)
                    .iter()
                    .all(|e| e.hz.is_none())
            );
        }
    }
}
#[test]
fn discontinuity() {
    let mut d = Detector::new(48000);
    d.push(&vec![0.; 48000], 0);
    d.push(&[0.3; 512], 49000);
    assert!(!d.ready());
    assert_eq!(d.drain_events().count(), 0);
}

#[test]
fn continuous_pitch_keeps_the_attack_clock_and_tracks_high_frets() {
    let mut detector = Detector::new(48000);
    detector.push(&[0.; 48000], 0);
    let mut frame = 48000;
    let mut phase = 0.0_f32;
    for hz in [220., 246.94, 220., 493.88] {
        let pcm: Vec<_> = (0..4800)
            .map(|_| {
                phase = (phase + std::f32::consts::TAU * hz / 48000.) % std::f32::consts::TAU;
                0.18 * phase.sin()
            })
            .collect();
        detector.push(&pcm, frame);
        frame += pcm.len() as u64;
        assert!((detector.tracked_pitch().unwrap() - hz).abs() < 1.);
        assert!(detector.ready());
    }
    assert!(detector.drain_events().any(|e| e.hz.is_some()));
}

#[test]
fn tuner_follows_sustained_pitch_without_another_attack() {
    for rate in [44100, 48000] {
        let mut detector = Detector::new(rate);
        let mut phase = 0.0_f32;
        for hz in [78.2, 82.41, 84.0, 110., 146.83, 196., 246.94, 329.63] {
            let pcm: Vec<_> = (0..rate / 4)
                .map(|_| {
                    phase =
                        (phase + std::f32::consts::TAU * hz / rate as f32) % std::f32::consts::TAU;
                    0.3 * phase.sin() + 0.12 * (phase * 2.).sin()
                })
                .collect();
            let readings: Vec<_> = pcm.chunks(512).filter_map(|x| detector.tune(x)).collect();
            assert!((6..=8).contains(&readings.len()));
            for f in readings.iter().rev().take(4) {
                assert!((1200. * (f / hz).log2()).abs() < 2., "{rate} {hz} {f}");
            }
        }
        assert_eq!(detector.tune(&vec![0.; rate / 10]), Some(0.));
        assert_eq!(detector.tune(&vec![1.; rate / 10]), Some(0.));
        assert!(detector.clipped);
        detector.reset();
        assert_eq!(detector.tune(&[0.; 512]), None);
        assert_eq!(detector.drain_events().count(), 0);
    }
}

#[test]
fn tuner_resolves_open_strings_with_dominant_overtones() {
    for rate in [16000, 44100, 48000, 96000] {
        for hz in [82.41, 110., 146.83, 196., 246.94, 329.63] {
            for (fundamental, harmonic, offset) in
                [(0.16, 2., 0.), (0.28, 2., 0.), (0.19, 3., 1.54)]
            {
                let mut detector = Detector::new(rate);
                let pcm: Vec<_> = (0..rate / 3)
                    .map(|i| {
                        let t = i as f32 / rate as f32;
                        let phase = std::f32::consts::TAU * hz * t;
                        0.2 * (-2. * t).exp()
                            * (fundamental * phase.sin() + (harmonic * phase + offset).sin())
                    })
                    .collect();
                let readings: Vec<_> = pcm.chunks(512).filter_map(|x| detector.tune(x)).collect();
                assert!(readings.len() >= 9);
                for f in &readings {
                    assert!(
                        (1200. * (f / hz).log2()).abs() < 3.,
                        "{rate} Hz, {hz} x {harmonic}, {fundamental}: {readings:?}"
                    );
                }
            }
        }
    }
}

#[test]
fn tuner_keeps_high_e_with_a_fading_b_string() {
    let rate = 48000;
    let mut detector = Detector::new(rate);
    let pcm: Vec<_> = (0..rate / 2)
        .map(|i| {
            let t = i as f32 / rate as f32;
            let phase = std::f32::consts::TAU * t;
            0.2 * (329.63 * phase).sin() + 0.04 * (-4. * t).exp() * (246.94 * phase).sin()
        })
        .collect();
    let readings: Vec<_> = pcm.chunks(512).filter_map(|x| detector.tune(x)).collect();
    assert!(
        readings.iter().all(|&hz| (hz - 329.63).abs() < 5.),
        "{readings:?}"
    );
}

#[test]
fn tuner_hears_quiet_strings_but_rejects_noise_and_pure_high_tones() {
    let rate = 48000;
    let mut detector = Detector::new(rate);
    let mut seed = 123u32;
    for hz in [
        82.41, 110., 146.83, 196., 246.94, 329.63, 0., 440., 493.88, 659.25,
    ] {
        let pcm: Vec<_> = (0..rate / 3)
            .map(|i| {
                seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
                let noise = seed as f32 / u32::MAX as f32 - 0.5;
                let phase = std::f32::consts::TAU * hz * i as f32 / rate as f32;
                if hz == 0. {
                    0.1 * noise
                } else if hz > 400. {
                    0.1 * phase.sin()
                } else {
                    0.0016 * (phase.sin() + noise)
                }
            })
            .collect();
        let readings: Vec<_> = pcm.chunks(512).filter_map(|x| detector.tune(x)).collect();
        if hz == 0. || hz > 400. {
            assert!(readings.iter().all(|&f| f == 0.), "{hz} {readings:?}");
        } else {
            let good = readings
                .iter()
                .filter(|&&f| (1200. * (f / hz).log2()).abs() < 5.)
                .count();
            assert!(good >= 8, "{hz} {readings:?}");
        }
        detector.reset();
    }
}

use dsp::Detector;
use std::io::{self, Read};

fn main() {
    let mut bytes = Vec::new();
    io::stdin().read_to_end(&mut bytes).unwrap();
    let pcm: Vec<_> = bytes
        .as_chunks::<4>()
        .0
        .iter()
        .copied()
        .map(f32::from_le_bytes)
        .collect();
    let mut detector = Detector::new(48000);
    detector.push(&pcm, 0);
    let events: Vec<_> = detector.drain_events().filter(|e| e.hz.is_some()).collect();
    assert_eq!(events.len(), 1);
    println!("{} {}", events[0].onset, events[0].hz.unwrap());
}

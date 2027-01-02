use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Detector(dsp::Detector);

#[wasm_bindgen]
impl Detector {
    #[wasm_bindgen(constructor)]
    pub fn new(rate: u32) -> Result<Detector, JsError> {
        if !(16000..=96000).contains(&rate) {
            return Err(JsError::new("unsupported sample rate"));
        }
        Ok(Self(dsp::Detector::new(rate as usize)))
    }
    pub fn push(&mut self, samples: &[f32], frame: f64) -> Result<(), JsError> {
        if frame.fract() != 0. || frame < 0. || frame + samples.len() as f64 > 9007199254740991. {
            return Err(JsError::new("invalid frame"));
        }
        self.0.push(samples, frame as u64);
        Ok(())
    }
    pub fn reset(&mut self) {
        self.0.reset();
    }
    pub fn tune(&mut self, samples: &[f32]) -> Option<f32> {
        self.0.tune(samples)
    }
    pub fn tracked_pitch(&mut self) -> Option<f32> {
        self.0.tracked_pitch()
    }
    // Flat records: onset, last analyzed frame, Hz (zero while pending), quality.
    pub fn drain_events(&mut self) -> Vec<f64> {
        self.0
            .drain_events()
            .flat_map(|e| {
                [
                    e.onset as f64,
                    e.emitted as f64,
                    e.hz.unwrap_or_default() as f64,
                    e.confidence as f64,
                ]
            })
            .collect()
    }
    pub fn level(&self) -> f32 {
        self.0.level
    }
    pub fn noise(&self) -> f32 {
        self.0.noise()
    }
    pub fn ready(&self) -> bool {
        self.0.ready()
    }
    pub fn clipped(&self) -> bool {
        self.0.clipped
    }
}

//! Browser bindings for `game-core`.

use game_core::Game as Core;
use rapier3d::prelude::Vector;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Game {
    core: Core,
    /// `LOG_STRIDE` floats per log, read directly by JS: position, quaternion,
    /// scale, heat, burned, burning.
    log_state: Vec<f32>,
}

const LOG_STRIDE: usize = 11;

#[wasm_bindgen]
impl Game {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Self {
        let core = Core::new(seed);
        let mut game = Self {
            log_state: vec![0.0; core.log_count() * LOG_STRIDE],
            core,
        };
        game.write_log_state();
        game
    }

    pub fn advance(&mut self, frame_seconds: f32) {
        self.core.advance(frame_seconds);
        self.write_log_state();
    }

    pub fn log_count(&self) -> usize {
        self.core.log_count()
    }

    pub fn log_stride(&self) -> usize {
        LOG_STRIDE
    }

    pub fn fire_level(&self) -> f32 {
        self.core.fire_level()
    }

    pub fn fire_flare(&self) -> f32 {
        self.core.fire_flare()
    }

    /// Address of the log state in wasm memory.
    pub fn log_state_ptr(&self) -> *const f32 {
        self.log_state.as_ptr()
    }

    /// Triangle list positions for one log.
    pub fn log_positions(&self, log: usize) -> Vec<f32> {
        let shape = self.core.log_shape(log);
        shape.triangles.iter().flat_map(|p| p.to_array()).collect()
    }

    /// Surface id for each triangle: 0 bark, 1 split face, 2 end grain.
    pub fn log_surfaces(&self, log: usize) -> Vec<u8> {
        let shape = self.core.log_shape(log);
        shape.surfaces.iter().map(|&s| s as u8).collect()
    }

    /// Eleven floats per prop: kind, position, quaternion, size.
    pub fn props(&self) -> Vec<f32> {
        let mut out = Vec::new();
        for prop in self.core.props() {
            out.push(prop.kind as u8 as f32);
            out.extend(prop.pose.translation.to_array());
            out.extend(prop.pose.rotation.to_array());
            out.extend(prop.size.to_array());
        }
        out
    }

    /// Index of the log under a ray, if any.
    pub fn pick(&self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32) -> Option<usize> {
        self.core
            .pick(Vector::new(ox, oy, oz), Vector::new(dx, dy, dz))
    }

    pub fn grab(&mut self, log: usize) {
        self.core.grab(log);
    }

    pub fn move_held(&mut self, x: f32, y: f32, z: f32) {
        self.core.move_held(Vector::new(x, y, z));
    }

    pub fn release(&mut self) {
        self.core.release();
    }

    fn write_log_state(&mut self) {
        for (i, out) in self
            .log_state
            .as_chunks_mut::<LOG_STRIDE>()
            .0
            .iter_mut()
            .enumerate()
        {
            let pose = self.core.log_pose(i);
            out[..3].copy_from_slice(&pose.translation.to_array());
            out[3..7].copy_from_slice(&pose.rotation.to_array());
            out[7] = self.core.log_scale(i);
            out[8] = self.core.log_heat(i);
            out[9] = self.core.log_burned(i);
            out[10] = f32::from(self.core.log_is_burning(i));
        }
    }
}

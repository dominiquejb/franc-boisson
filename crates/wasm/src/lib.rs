//! Browser bindings for `game-core`.

use game_core::Game as Core;
use rapier3d::prelude::Vector;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Game {
    core: Core,
    /// `[x, y, z, qx, qy, qz, qw]` per log, read directly by JS.
    transforms: Vec<f32>,
}

#[wasm_bindgen]
impl Game {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Self {
        let core = Core::new(seed);
        let mut game = Self {
            transforms: vec![0.0; core.log_count() * 7],
            core,
        };
        game.write_transforms();
        game
    }

    pub fn advance(&mut self, frame_seconds: f32) {
        self.core.advance(frame_seconds);
        self.write_transforms();
    }

    pub fn log_count(&self) -> usize {
        self.core.log_count()
    }

    /// Address of the transforms in wasm memory: seven floats per log.
    pub fn transforms_ptr(&self) -> *const f32 {
        self.transforms.as_ptr()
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

    fn write_transforms(&mut self) {
        for (i, out) in self
            .transforms
            .as_chunks_mut::<7>()
            .0
            .iter_mut()
            .enumerate()
        {
            let pose = self.core.log_pose(i);
            out[..3].copy_from_slice(&pose.translation.to_array());
            out[3..].copy_from_slice(&pose.rotation.to_array());
        }
    }
}

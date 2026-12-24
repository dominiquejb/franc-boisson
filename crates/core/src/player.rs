//! Walking around the camp.

use crate::layout::{self, Obstacle};
use rapier3d::prelude::Vector;

const RADIUS: f32 = 0.25;
/// How close anyone wants to stand to the middle of the fire.
const FIRE_RADIUS: f32 = 0.8;

pub struct Player {
    /// Feet position. Y is always 0.
    pub position: Vector,
}

impl Player {
    pub fn new() -> Self {
        Self {
            position: Vector::new(0.0, 0.0, 1.75),
        }
    }

    /// Moves by a horizontal offset, sliding along anything solid.
    pub fn walk(&mut self, x: f32, z: f32, obstacles: &[Obstacle]) {
        let offset = Vector::new(x, 0.0, z);
        if !offset.is_finite() {
            return;
        }
        // Short hops, so a slow frame can't step over something.
        let hops = (offset.length() / (RADIUS * 0.5)).ceil().min(64.0);
        for _ in 0..hops as usize {
            self.position += offset / hops;
            // Twice, because one push can end inside a neighbour.
            for _ in 0..2 {
                for obstacle in obstacles {
                    self.position = obstacle.push_out(self.position, RADIUS);
                }
                let distance = self.position.length().max(1e-3);
                self.position *= distance.max(FIRE_RADIUS + RADIUS) / distance;
                self.position = layout::keep_in_bounds(self.position);
            }
        }
    }
}

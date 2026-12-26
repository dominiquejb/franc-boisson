//! Logs knocking into things, for their sounds. Doesn't affect the simulation.

use crate::{Game, TIMESTEP};
use rapier3d::prelude::Vector;

/// Speed that a log has to lose within one step to be heard, in metres per second.
const AUDIBLE: f32 = 0.18;
/// One clatter can touch many times. This keeps it from sounding like a drill.
const QUIET_SECONDS: f32 = 0.09;
/// Enough for a collapse. Any more would only be noise.
const MAX_WAITING: usize = 24;

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Hit {
    pub log: usize,
    pub position: Vector,
    /// Speed lost, in metres per second.
    pub speed: f32,
    /// Hit wood, rather than the ground or a stone.
    pub on_wood: bool,
}

#[derive(Default)]
pub(crate) struct Hits {
    waiting: Vec<Hit>,
    /// Velocity after the last step and time left to keep quiet, for each log.
    logs: Vec<(Vector, f32)>,
}

impl Game {
    /// Everything that was hit since the last call.
    pub fn take_hits(&mut self) -> Vec<Hit> {
        std::mem::take(&mut self.hits.waiting)
    }

    /// Call after every physics step.
    pub(crate) fn listen_for_hits(&mut self) {
        self.hits.logs.resize(self.logs.len(), (Vector::ZERO, 0.0));
        for i in 0..self.logs.len() {
            let Some(body) = self.world.bodies.get(self.logs[i].body) else {
                continue;
            };
            let (now, position) = (body.linvel(), body.translation());
            let (before, quiet) = self.hits.logs[i];
            self.hits.logs[i] = (now, (quiet - TIMESTEP).max(0.0));
            // Only slowing down counts, so the log that was hit doesn't sound too.
            let speed = (before - now).dot(before.normalize_or_zero());
            if speed < AUDIBLE || quiet > 0.0 || self.hits.waiting.len() >= MAX_WAITING {
                continue;
            }
            // A held log also slows down by itself, without touching anything.
            let Some(on_wood) = self.touching_wood(i) else {
                continue;
            };
            self.hits.logs[i].1 = QUIET_SECONDS;
            self.hits.waiting.push(Hit {
                log: i,
                position,
                speed,
                on_wood,
            });
        }
    }

    /// Whether a log touches other wood, or nothing if it touches nothing at all.
    pub(crate) fn touching_wood(&self, log: usize) -> Option<bool> {
        let collider = self.world.bodies[self.logs[log].body].colliders()[0];
        let mut touching = None;
        for pair in self.world.contact_pairs_with(collider) {
            if !pair.has_any_active_contact() {
                continue;
            }
            let other = if pair.collider1 == collider {
                pair.collider2
            } else {
                pair.collider1
            };
            // Only logs have a body. Everything else is fixed in place.
            let is_wood = self.world.colliders[other].parent().is_some()
                || self.base.contains(&other)
                || self.cabin.contains(&other);
            touching = Some(touching == Some(true) || is_wood);
        }
        touching
    }
}

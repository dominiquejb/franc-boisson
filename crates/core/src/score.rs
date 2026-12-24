//! Points for each log that comes to rest on the tower.

use crate::Game;
use rapier3d::prelude::Vector;

/// The higher a log lies, the more it's worth.
const POINTS_PER_METRE: f32 = 400.0;
/// What a log placed instantly is multiplied by. It drops steadily to 1.
const MAX_SPEED_BONUS: f32 = 3.0;
const SPEED_BONUS_SECONDS: f32 = 30.0;

/// How the latest log scored: `height_points * speed * drink`, rounded.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Award {
    pub points: u32,
    pub height_points: f32,
    pub speed: f32,
    pub drink: f32,
    pub position: Vector,
}

#[derive(Default)]
pub(crate) struct Score {
    total: u32,
    last: Option<Award>,
    /// Time spent choosing and placing this turn's log.
    seconds: f32,
    drunkenness: f32,
    tower_height: f32,
}

impl Score {
    /// Call while the player is still choosing or placing a log.
    pub fn tick(&mut self, seconds: f32) {
        self.seconds += seconds;
    }

    fn speed_bonus(&self) -> f32 {
        let left = (1.0 - self.seconds / SPEED_BONUS_SECONDS).max(0.0);
        1.0 + (MAX_SPEED_BONUS - 1.0) * left
    }

    pub fn award(&mut self, position: Vector, tower_height: f32) {
        let height_points = (position.y * POINTS_PER_METRE).max(1.0).round();
        let speed = self.speed_bonus();
        let drink = 1.0 + self.drunkenness;
        let points = (height_points * speed * drink).round() as u32;
        self.total += points;
        self.last = Some(Award {
            points,
            height_points,
            speed,
            drink,
            position,
        });
        self.tower_height = tower_height;
        self.seconds = 0.0;
    }
}

impl Game {
    pub fn score(&self) -> u32 {
        self.score.total
    }

    pub fn last_award(&self) -> Option<Award> {
        self.score.last
    }

    /// What a log let go of right now would be multiplied by for speed.
    pub fn speed_bonus(&self) -> f32 {
        self.score.speed_bonus()
    }

    /// Top of the tower in metres, as of the last log placed.
    pub fn tower_height(&self) -> f32 {
        self.score.tower_height
    }

    /// How drunk the player is: 0 is sober, 1 doubles every log's points. Nothing
    /// in the game sets this yet.
    pub fn set_drunkenness(&mut self, drunkenness: f32) {
        self.score.drunkenness = drunkenness.max(0.0);
    }
}

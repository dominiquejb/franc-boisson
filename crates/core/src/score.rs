//! Points for each log that comes to rest on the tower, and for its collapse.

use crate::{Game, MAX_PLAYERS};
use rapier3d::prelude::Vector;

/// The higher a log lies, the more it's worth.
const POINTS_PER_METRE: f32 = 400.0;
/// What a log placed instantly is multiplied by. It drops steadily to 1.
const MAX_SPEED_BONUS: f32 = 3.0;
const SPEED_BONUS_SECONDS: f32 = 30.0;

/// How the latest log scored: `height_points * speed * drink`, rounded.
#[derive(Clone, Copy, PartialEq, Debug, Default)]
pub struct Award {
    /// Who placed it.
    pub seat: usize,
    pub points: u32,
    pub height_points: f32,
    pub speed: f32,
    pub drink: f32,
    pub position: Vector,
}

/// Who made the tower collapse, and what that did to everybody's points.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Collapse {
    /// Kept here, as the turn passes on if they storm off.
    pub culprit: usize,
    /// For each seat. The culprit can lose less than the penalty, as nobody goes below zero.
    pub changes: [i32; MAX_PLAYERS],
}

#[derive(Default)]
pub(crate) struct Score {
    pub last: Option<Award>,
    /// Nothing while the tower stands, or when it fell with nobody else around.
    pub collapse: Option<Collapse>,
    /// Time spent choosing and placing this turn's log.
    pub seconds: f32,
    pub tower_height: f32,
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

    /// Returns the points.
    pub fn award(
        &mut self,
        seat: usize,
        position: Vector,
        tower_height: f32,
        drunkenness: f32,
    ) -> u32 {
        let height_points = (position.y * POINTS_PER_METRE).max(1.0).round();
        let speed = self.speed_bonus();
        let drink = 1.0 + drunkenness;
        let points = (height_points * speed * drink).round() as u32;
        self.last = Some(Award {
            seat,
            points,
            height_points,
            speed,
            drink,
            position,
        });
        self.tower_height = tower_height;
        self.seconds = 0.0;
        points
    }
}

impl Game {
    /// Your own points.
    pub fn score(&self) -> u32 {
        self.points(self.my_seat())
    }

    pub fn last_award(&self) -> Option<Award> {
        self.score.last
    }

    /// How the collapse was paid for. Nothing if there was none, or no company.
    pub fn collapse(&self) -> Option<Collapse> {
        self.score.collapse
    }

    /// The current player pays, and those who went before them profit, each half as much as
    /// the next. The last one gets nothing, unless there's only one. Call once per collapse.
    pub(crate) fn settle_collapse(&mut self) {
        let others = self.seats.others_before();
        if others.is_empty() {
            return;
        }
        let culprit = self.seats.current;
        let before: Vec<u32> = self.seats.list.iter().map(|seat| seat.points).collect();
        self.punish(1 << culprit, self.rules.collapse_penalty);
        let winners = (others.len() - 1).max(1);
        for (i, &seat) in others[..winners].iter().enumerate() {
            let points = &mut self.seats.list[seat].points;
            *points = points.saturating_add(self.rules.collapse_reward >> i);
        }
        let mut changes = [0; MAX_PLAYERS];
        for (seat, &points) in before.iter().enumerate() {
            changes[seat] = self.points(seat).wrapping_sub(points) as i32;
        }
        self.score.collapse = Some(Collapse { culprit, changes });
    }

    /// What a log let go of right now would be multiplied by for speed.
    pub fn speed_bonus(&self) -> f32 {
        self.score.speed_bonus()
    }

    /// Top of the tower in metres, as of the last log placed.
    pub fn tower_height(&self) -> f32 {
        self.score.tower_height
    }
}

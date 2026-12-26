//! Time limits, and who has to sit on a bench while somebody else builds.
//!
//! Nobody waits long for a player. Whoever is late loses points, and the game goes on.
//! Alone there's nobody to keep waiting, so none of this applies.

use crate::{Game, MAX_PLAYERS, Phase};
use rapier3d::prelude::Vector;

/// In seconds and points. Without a limit when zero.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Rules {
    /// How long the tower stays frozen at the start of a turn.
    pub grace: f32,
    /// To choose a log and place it, including the grace period.
    pub place: f32,
    /// For everybody but the next player to sit down.
    pub sit: f32,
    pub place_penalty: u32,
    pub sit_penalty: u32,
    /// For whoever makes the tower collapse, with company.
    pub collapse_penalty: u32,
    /// For the player just before them. It halves for each one before that.
    pub collapse_reward: u32,
}

impl Default for Rules {
    /// Only the grace period. The rest is up to whoever makes the game.
    fn default() -> Self {
        Self {
            grace: 5.0,
            place: 0.0,
            sit: 0.0,
            place_penalty: 0,
            sit_penalty: 0,
            collapse_penalty: 0,
            collapse_reward: 0,
        }
    }
}

/// Which of the players are on a bench, as far as this computer knows.
#[derive(Clone, Copy, Default)]
pub(crate) struct Benches {
    sitting: [bool; MAX_PLAYERS],
}

impl Game {
    /// Everyone's computer needs the same ones.
    pub fn set_rules(&mut self, rules: Rules) {
        self.rules = rules;
        if self.turns.turn == 1 && self.phase() == Phase::Grace {
            self.turns.grace_left = rules.grace;
            self.turns.time_left = rules.place;
        }
    }

    /// Passes on whether somebody else is on a bench.
    pub fn set_sitting(&mut self, seat: usize, is_sitting: bool) {
        if let Some(sitting) = self.benches.sitting.get_mut(seat) {
            *sitting = is_sitting;
        }
    }

    pub fn is_sitting(&self, seat: usize) -> bool {
        if seat == self.my_seat() {
            self.spot().is_some()
        } else {
            self.benches.sitting.get(seat).is_some_and(|&sits| sits)
        }
    }

    /// Whether the next turn waits for this player to sit down.
    pub fn has_to_sit(&self, seat: usize) -> bool {
        self.phase() == Phase::Waiting
            && seat != self.current_seat()
            && self.is_here(seat)
            && !self.is_sitting(seat)
    }

    /// Seconds until someone is punished, if anyone is about to be.
    pub fn time_left(&self) -> Option<f32> {
        let has_limit = match self.phase() {
            Phase::Waiting => true,
            Phase::Grace | Phase::Building => self.has_place_limit(),
            Phase::Collapsed => false,
        };
        has_limit.then_some(self.turns.time_left)
    }

    /// Whether the latest turn began without waiting any longer for this player to sit.
    pub fn has_stood_too_long(&self, seat: usize) -> bool {
        self.turns.stood & (1 << seat) != 0
    }

    /// Whether the latest turn began because this player took too long.
    pub fn was_too_slow(&self, seat: usize) -> bool {
        self.turns.too_slow & (1 << seat) != 0
    }

    /// Where people can sit: two places on each bench.
    pub fn spots(&self) -> &[Vector] {
        &self.spots
    }

    /// Sits down on one of `spots`.
    pub fn sit_down(&mut self, spot: usize) {
        if let Some(&at) = self.spots.get(spot) {
            self.release();
            self.player.sit(spot, at);
        }
    }

    pub fn stand_up(&mut self) {
        self.player.stand_up();
    }

    /// Which of `spots` the player is on.
    pub fn spot(&self) -> Option<usize> {
        self.player.spot
    }

    pub(crate) fn has_company(&self) -> bool {
        self.seats.list.iter().filter(|seat| seat.is_here).count() > 1
    }

    pub(crate) fn has_place_limit(&self) -> bool {
        self.rules.place > 0.0 && self.has_company()
    }

    /// One bit for each player who has to sit.
    pub(crate) fn standing(&self) -> u32 {
        (0..self.seat_count())
            .filter(|&seat| self.has_to_sit(seat))
            .fold(0, |bits, seat| bits | 1 << seat)
    }

    pub(crate) fn punish(&mut self, players: u32, penalty: u32) {
        for (seat, player) in self.seats.list.iter_mut().enumerate() {
            if players & (1 << seat) != 0 {
                player.points = player.points.saturating_sub(penalty);
            }
        }
    }
}

//! Who is playing, and whose turn it is.
//!
//! Everyone's computer has its own `Game`, but only the one of the player whose turn it is
//! moves the logs and burns the fire. The others watch, and get the state through
//! `save` and `load`. So passing the turn also passes on the tower.
//!
//! Where someone stands and how drunk they are is up to their own computer, and isn't here.

use crate::Game;
use rapier3d::prelude::Vector;

pub const MAX_PLAYERS: usize = 6;
/// Clear of the fire and the stones around it.
const DROP_RADIUS: f32 = 1.3;

#[derive(Clone, Copy, PartialEq, Debug)]
pub(crate) struct Seat {
    pub is_here: bool,
    pub points: u32,
}

impl Seat {
    pub const NEW: Self = Self {
        is_here: true,
        points: 0,
    };
    const EMPTY: Self = Self {
        is_here: false,
        points: 0,
    };
}

/// Turns go around in the order of the seats.
pub(crate) struct Seats {
    pub list: Vec<Seat>,
    pub current: usize,
    /// The player at this computer.
    pub me: usize,
}

impl Seats {
    pub fn alone() -> Self {
        Self {
            list: vec![Seat::NEW],
            current: 0,
            me: 0,
        }
    }

    /// Whoever is here after the current player, which is themself if they're alone.
    pub fn next(&self) -> usize {
        let count = self.list.len();
        (1..=count)
            .map(|step| (self.current + step) % count)
            .find(|&seat| self.list[seat].is_here)
            .unwrap_or(self.current)
    }

    /// The others who are here, from the one who went just before the current player
    /// and back through the turn order.
    pub fn others_before(&self) -> Vec<usize> {
        let count = self.list.len();
        (1..count)
            .map(|step| (self.current + count - step) % count)
            .filter(|&seat| self.list[seat].is_here)
            .collect()
    }
}

impl Game {
    /// Which seat the player at this computer has.
    pub fn take_seat(&mut self, seat: usize) {
        if seat < self.seats.list.len() && seat != self.seats.me {
            self.seats.me = seat;
            self.held = None;
        }
    }

    pub fn my_seat(&self) -> usize {
        self.seats.me
    }

    /// Whose turn it is. After a collapse, whoever caused it.
    pub fn current_seat(&self) -> usize {
        self.seats.current
    }

    pub fn is_my_turn(&self) -> bool {
        self.seats.current == self.seats.me
    }

    /// Seats taken so far, including by players who left.
    pub fn seat_count(&self) -> usize {
        self.seats.list.len()
    }

    pub fn is_here(&self, seat: usize) -> bool {
        self.seats.list.get(seat).is_some_and(|seat| seat.is_here)
    }

    pub fn points(&self, seat: usize) -> u32 {
        self.seats.list.get(seat).map_or(0, |seat| seat.points)
    }

    /// Someone new sits down, or comes back to their seat and their points. Everyone's
    /// computer has to be told, unless it loads a save from one that was.
    pub fn join(&mut self, seat: usize) -> bool {
        if seat >= MAX_PLAYERS {
            return false;
        }
        let count = self.seats.list.len().max(seat + 1);
        self.seats.list.resize(count, Seat::EMPTY);
        self.seats.list[seat].is_here = true;
        // Nobody was left to play.
        if !self.is_here(self.seats.current) {
            self.pass_turn();
        }
        true
    }

    /// Skips someone from now on. If it was their turn, their log drops and the next player
    /// starts with the tower as it is.
    pub fn leave(&mut self, seat: usize) {
        if !self.is_here(seat) {
            return;
        }
        self.seats.list[seat].is_here = false;
        if self.seats.current == seat {
            self.pass_turn();
        }
    }

    /// After a collapse there are no more turns, only someone who has to start the next game.
    pub(crate) fn pass_turn(&mut self) {
        if self.phase() == crate::Phase::Collapsed {
            self.give_turn(self.seats.next());
        } else {
            self.drop_held_beside_fire();
            self.start_next_turn();
            // Nothing was placed, and the next player gets their full speed bonus.
            self.score.last = None;
            self.score.seconds = 0.0;
        }
    }

    /// Left hanging over the tower, a log would be frozen up there with it, and then fall on it
    /// in somebody else's turn.
    fn drop_held_beside_fire(&mut self) {
        let Some(held) = self.held.take() else { return };
        let Some(body) = self.world.bodies.get_mut(self.logs[held.log].body) else {
            return;
        };
        let at = body.translation();
        let distance = at.x.hypot(at.z);
        if distance < DROP_RADIUS {
            let out = if distance > 1e-3 {
                Vector::new(at.x, 0.0, at.z) / distance
            } else {
                Vector::Z
            };
            let beside = out * DROP_RADIUS + Vector::Y * at.y;
            body.set_translation(beside, true);
        }
        body.set_linvel(Vector::ZERO, true);
        body.set_angvel(Vector::ZERO, true);
    }

    pub(crate) fn give_turn(&mut self, seat: usize) {
        if seat == self.seats.current {
            return;
        }
        self.seats.current = seat;
        self.held = None;
        self.since_load = f32::INFINITY;
    }
}

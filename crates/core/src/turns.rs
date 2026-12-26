//! The turn loop: a frozen moment to choose a log, then building against the
//! fire until the log is resting on the tower or the tower has fallen.

use crate::{Game, TIMESTEP, fire};
use rapier3d::prelude::*;

/// How long the tower stays frozen at the start of a turn.
const GRACE_SECONDS: f32 = 5.0;
/// A held log this close to the fire's axis ends the grace period.
const APPROACH_RADIUS: f32 = 0.95;
/// After this long, the tower burns one time faster, and so on.
const IMPATIENCE_SECONDS: f32 = 20.0;

/// Nothing may move or turn further than this, for this long, for a log to
/// count as placed. Speed is no guide, as logs can tremble on the spot forever.
const CALM_DISTANCE: f32 = 0.012;
const CALM_ANGLE: f32 = 0.08;
const CALM_SECONDS: f32 = 1.0;
/// The odd round log rocks in place forever. If nothing has fallen by now, the
/// placement stands, and freezing the tower stops the rocking.
const MAX_SETTLE_SECONDS: f32 = 5.0;

/// A tower log that drops further than this in one turn has fallen.
const FALL_HEIGHT: f32 = 0.25;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Phase {
    /// The tower is frozen while the player picks a log.
    Grace = 0,
    /// Physics and fire are running.
    Building = 1,
    Collapsed = 2,
}

/// Something worth telling the player.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Hint {
    None = 0,
    /// This turn's log is lying on the coals, which doesn't count.
    OnCoals = 1,
    /// This turn's log is placed, but something is still moving.
    Settling = 2,
}

#[derive(Clone)]
pub(crate) struct Turns {
    pub phase: Phase,
    pub hint: Hint,
    pub turn: u32,
    pub grace_left: f32,
    /// Time spent building with nothing placed yet.
    pub dawdled: f32,
    pub calm: f32,
    /// Time since this turn's log was let go in the pit.
    pub settling: f32,
    /// Whether there was a tower when the turn began.
    pub had_tower: bool,
}

impl Phase {
    pub(crate) fn from_number(number: u32) -> Option<Self> {
        [Self::Grace, Self::Building, Self::Collapsed]
            .into_iter()
            .find(|&phase| phase as u32 == number)
    }
}

impl Hint {
    pub(crate) fn from_number(number: u32) -> Option<Self> {
        [Self::None, Self::OnCoals, Self::Settling]
            .into_iter()
            .find(|&hint| hint as u32 == number)
    }
}

impl Turns {
    pub fn new() -> Self {
        Self {
            phase: Phase::Grace,
            hint: Hint::None,
            turn: 1,
            grace_left: GRACE_SECONDS,
            dawdled: 0.0,
            calm: 0.0,
            settling: 0.0,
            had_tower: false,
        }
    }

    /// How fast logs are used up compared to normal.
    pub fn burn_speed(&self) -> f32 {
        match self.phase {
            Phase::Grace => 0.0,
            Phase::Building => 1.0 + self.dawdled / IMPATIENCE_SECONDS,
            Phase::Collapsed => 1.0,
        }
    }
}

impl Game {
    pub fn phase(&self) -> Phase {
        self.turns.phase
    }

    pub fn hint(&self) -> Hint {
        self.turns.hint
    }

    /// Counts from 1.
    pub fn turn(&self) -> u32 {
        self.turns.turn
    }

    /// Fraction of the grace period remaining.
    pub fn grace_left(&self) -> f32 {
        self.turns.grace_left / GRACE_SECONDS
    }

    /// Number of logs in the tower that haven't burned away.
    pub fn tower_size(&self) -> usize {
        self.tower().count()
    }

    fn tower(&self) -> impl Iterator<Item = usize> {
        (0..self.logs.len()).filter(|&i| self.logs[i].in_tower && self.body(i).is_some())
    }

    fn body(&self, log: usize) -> Option<&RigidBody> {
        self.world.bodies.get(self.logs[log].body)
    }

    pub(crate) fn step_turn(&mut self) {
        match self.turns.phase {
            Phase::Grace => {
                self.score.tick(TIMESTEP);
                self.turns.grace_left = (self.turns.grace_left - TIMESTEP).max(0.0);
                if self.turns.grace_left == 0.0 || self.is_log_arriving() {
                    self.turns.grace_left = 0.0;
                    self.turns.phase = Phase::Building;
                    self.set_tower_frozen(false);
                }
            }
            Phase::Building => self.step_building(),
            Phase::Collapsed => {}
        }
    }

    fn is_log_arriving(&self) -> bool {
        (0..self.logs.len())
            .filter(|&i| !self.logs[i].in_tower)
            .filter_map(|i| Some((i, self.body(i)?.translation())))
            .any(|(i, at)| {
                let held = self.held_log() == Some(i);
                fire::in_pit(at) || (held && at.x.hypot(at.z) < APPROACH_RADIUS)
            })
    }

    fn step_building(&mut self) {
        let fallen = self.tower().any(|i| {
            let at = self.logs[i].turn_height;
            self.body(i).is_some_and(|body| {
                let now = body.translation();
                !fire::in_pit(now) || at - now.y > FALL_HEIGHT
            })
        });
        // Stalling until it has all burned away is no way out.
        let burned_away = self.turns.had_tower && self.tower_size() == 0;
        if fallen || burned_away {
            self.turns.phase = Phase::Collapsed;
            self.turns.hint = Hint::None;
            return;
        }

        let added: Vec<usize> = (0..self.logs.len())
            .filter(|&i| !self.logs[i].in_tower && self.held_log() != Some(i))
            .filter(|&i| {
                self.body(i)
                    .is_some_and(|body| fire::in_pit(body.translation()))
            })
            .collect();
        if added.is_empty() {
            self.score.tick(TIMESTEP);
            self.turns.dawdled += TIMESTEP;
            self.turns.calm = 0.0;
            self.turns.settling = 0.0;
            self.turns.hint = Hint::None;
            return;
        }

        let mut calm = true;
        for log in &mut self.logs {
            let Some(body) = self.world.bodies.get(log.body) else {
                continue;
            };
            let now = *body.position();
            if !log.in_tower && !fire::in_pit(now.translation) {
                continue;
            }
            let moved = now.translation.distance(log.resting.translation);
            let turned = now.rotation.angle_between(log.resting.rotation);
            if moved > CALM_DISTANCE || turned > CALM_ANGLE {
                log.resting = now;
                calm = false;
            }
        }
        self.turns.calm = if calm {
            self.turns.calm + TIMESTEP
        } else {
            0.0
        };
        self.turns.settling += TIMESTEP;
        if self.turns.calm < CALM_SECONDS && self.turns.settling < MAX_SETTLE_SECONDS {
            self.turns.hint = Hint::Settling;
            return;
        }
        let highest = added
            .iter()
            .filter(|&&i| self.rests_on_tower(i))
            .filter_map(|&i| Some(self.body(i)?.translation()))
            .max_by(|a, b| a.y.total_cmp(&b.y));
        if let Some(position) = highest {
            let seat = self.current_seat();
            self.start_next_turn();
            let height = self.measure_tower();
            let points = self.score.award(seat, position, height, self.drunkenness());
            self.seats.list[seat].points += points;
        } else {
            self.score.tick(TIMESTEP);
            self.turns.hint = Hint::OnCoals;
            self.turns.dawdled += TIMESTEP;
        }
    }

    /// Top of the highest log in the tower.
    fn measure_tower(&self) -> f32 {
        self.tower()
            .filter_map(|i| self.body(i))
            .map(|body| {
                let collider = &self.world.colliders[body.colliders()[0]];
                collider.compute_aabb().maxs.y
            })
            .fold(0.0, f32::max)
    }

    fn rests_on_tower(&self, log: usize) -> bool {
        let Some(body) = self.body(log) else {
            return false;
        };
        let collider = body.colliders()[0];
        let mut supported = false;
        for pair in self.world.contact_pairs_with(collider) {
            if !pair.has_any_active_contact() {
                continue;
            }
            let other = if pair.collider1 == collider {
                pair.collider2
            } else {
                pair.collider1
            };
            if other == self.ground {
                return false;
            }
            supported |= self.base.contains(&other)
                || self.tower().any(|i| {
                    self.body(i)
                        .is_some_and(|body| body.colliders().contains(&other))
                });
        }
        supported
    }

    /// Freezes the tower for whoever is next.
    pub(crate) fn start_next_turn(&mut self) {
        // Anything else lying in the pit is part of the tower from now on.
        for log in &mut self.logs {
            if let Some(body) = self.world.bodies.get(log.body) {
                let at = body.translation();
                log.in_tower |= fire::in_pit(at);
                log.turn_height = at.y;
            }
        }
        if self
            .held
            .as_ref()
            .is_some_and(|h| self.logs[h.log].in_tower)
        {
            self.held = None;
        }
        self.turns = Turns {
            turn: self.turns.turn + 1,
            had_tower: self.tower_size() > 0,
            ..Turns::new()
        };
        self.set_tower_frozen(true);
        self.give_turn(self.seats.next());
    }

    fn set_tower_frozen(&mut self, frozen: bool) {
        for log in self.logs.iter().filter(|log| log.in_tower) {
            let Some(body) = self.world.bodies.get_mut(log.body) else {
                continue;
            };
            if frozen {
                body.set_linvel(Vector::ZERO, false);
                body.set_angvel(Vector::ZERO, false);
                body.set_body_type(RigidBodyType::Fixed, false);
            } else {
                body.set_body_type(RigidBodyType::Dynamic, true);
            }
        }
    }
}

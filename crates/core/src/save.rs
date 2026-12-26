//! Packing up the campfire, to pass it on to another computer.
//!
//! The same bytes serve for handing over a turn, for the others to watch, and for someone
//! who joins halfway. Log shapes aren't in there, as the seed is enough to make them again.
//! That only works between identical versions of the game.

use crate::fire::in_pit;
use crate::score::{Award, Collapse};
use crate::seats::{MAX_PLAYERS, Seat};
use crate::{Game, Held, Hint, Hits, Phase, Rules, Turns};
use rapier3d::prelude::*;

/// Change this along with anything below.
const FORMAT: u32 = 3;
/// Metres and radians per second.
const RESTING_SPEED: f32 = 0.05;
const RESTING_SPIN: f32 = 0.4;

/// The state of a log that isn't ash yet.
#[derive(Clone, Default)]
struct SavedLog {
    pose: Pose,
    /// Zero unless awake.
    velocity: Vector,
    spin: Vector,
    is_awake: bool,
    heat: f32,
    burned: f32,
    is_burning: bool,
    in_fire: bool,
    collider_scale: f32,
    in_tower: bool,
    turn_height: f32,
}

/// Reads or writes, so that both follow the same description.
trait Codec {
    fn number(&mut self, value: &mut u32);

    fn float(&mut self, value: &mut f32) {
        let mut bits = value.to_bits();
        self.number(&mut bits);
        *value = f32::from_bits(bits);
    }

    fn floats<const N: usize>(&mut self, mut values: [f32; N]) -> [f32; N] {
        for value in &mut values {
            self.float(value);
        }
        values
    }

    fn vector(&mut self, value: &mut Vector) {
        *value = Vector::from_array(self.floats(value.to_array()));
    }

    fn rotation(&mut self, value: &mut Rotation) {
        *value = Rotation::from_array(self.floats(value.to_array()));
    }

    fn flags(&mut self, flags: &mut [&mut bool]) {
        let mut bits = 0;
        for (i, flag) in flags.iter().enumerate() {
            bits |= u32::from(**flag) << i;
        }
        self.number(&mut bits);
        for (i, flag) in flags.iter_mut().enumerate() {
            **flag = bits & (1 << i) != 0;
        }
    }
}

struct Writer(Vec<u8>);

impl Codec for Writer {
    fn number(&mut self, value: &mut u32) {
        self.0.extend(value.to_le_bytes());
    }
}

struct Reader<'a> {
    left: &'a [u8],
    is_broken: bool,
}

impl Codec for Reader<'_> {
    fn number(&mut self, value: &mut u32) {
        if let Some((bytes, left)) = self.left.split_first_chunk() {
            *value = u32::from_le_bytes(*bytes);
            self.left = left;
        } else {
            self.is_broken = true;
        }
    }

    fn float(&mut self, value: &mut f32) {
        let mut bits = 0;
        self.number(&mut bits);
        let read = f32::from_bits(bits);
        if read.is_finite() {
            *value = read;
        } else {
            self.is_broken = true;
        }
    }
}

struct Save {
    format: u32,
    seed: u32,
    seats: Vec<Seat>,
    current: u32,
    phase: u32,
    hint: u32,
    turns: Turns,
    /// Level, flare and kindling.
    fire: [f32; 3],
    choosing_seconds: f32,
    tower_height: f32,
    award: Option<Award>,
    collapse: Option<Collapse>,
    held: Option<Held>,
    /// Nothing for ash.
    logs: Vec<Option<SavedLog>>,
}

impl Save {
    fn empty() -> Self {
        Self {
            format: 0,
            seed: 0,
            seats: Vec::new(),
            current: 0,
            phase: 0,
            hint: 0,
            turns: Turns::new(&Rules::default()),
            fire: [0.0; 3],
            choosing_seconds: 0.0,
            tower_height: 0.0,
            award: None,
            collapse: None,
            held: None,
            logs: Vec::new(),
        }
    }

    fn exchange(&mut self, codec: &mut impl Codec) {
        codec.number(&mut self.format);
        codec.number(&mut self.seed);
        let mut count = self.seats.len() as u32;
        codec.number(&mut count);
        self.seats
            .resize((count as usize).min(MAX_PLAYERS), Seat::NEW);
        for seat in &mut self.seats {
            codec.flags(&mut [&mut seat.is_here]);
            codec.number(&mut seat.points);
        }
        codec.number(&mut self.current);

        codec.number(&mut self.phase);
        codec.number(&mut self.hint);
        let turns = &mut self.turns;
        codec.number(&mut turns.turn);
        for value in [
            &mut turns.grace_left,
            &mut turns.time_left,
            &mut turns.dawdled,
            &mut turns.calm,
            &mut turns.settling,
        ] {
            codec.float(value);
        }
        codec.flags(&mut [&mut turns.had_tower]);
        codec.number(&mut turns.stood);
        codec.number(&mut turns.too_slow);

        self.fire = codec.floats(self.fire);
        codec.float(&mut self.choosing_seconds);
        codec.float(&mut self.tower_height);

        let mut has_award = self.award.is_some();
        let mut has_held = self.held.is_some();
        let mut has_collapse = self.collapse.is_some();
        codec.flags(&mut [&mut has_award, &mut has_held, &mut has_collapse]);
        if has_award {
            let award = self.award.get_or_insert_default();
            let mut seat = award.seat as u32;
            codec.number(&mut seat);
            award.seat = seat as usize;
            codec.number(&mut award.points);
            codec.float(&mut award.height_points);
            codec.float(&mut award.speed);
            codec.float(&mut award.drink);
            codec.vector(&mut award.position);
        }
        if has_held {
            let held = self.held.get_or_insert_default();
            let mut log = held.log as u32;
            codec.number(&mut log);
            held.log = log as usize;
            codec.vector(&mut held.target);
            codec.rotation(&mut held.rotation);
        }

        if has_collapse {
            let collapse = self.collapse.get_or_insert_default();
            let mut culprit = collapse.culprit as u32;
            codec.number(&mut culprit);
            collapse.culprit = culprit as usize;
            for change in &mut collapse.changes {
                let mut bits = change.cast_unsigned();
                codec.number(&mut bits);
                *change = bits.cast_signed();
            }
        }

        for slot in &mut self.logs {
            let mut is_left = slot.is_some();
            let log = slot.get_or_insert_default();
            codec.flags(&mut [
                &mut is_left,
                &mut log.is_awake,
                &mut log.is_burning,
                &mut log.in_fire,
                &mut log.in_tower,
            ]);
            if !is_left {
                *slot = None;
                continue;
            }
            codec.vector(&mut log.pose.translation);
            codec.rotation(&mut log.pose.rotation);
            if log.is_awake {
                codec.vector(&mut log.velocity);
                codec.vector(&mut log.spin);
            }
            codec.float(&mut log.heat);
            codec.float(&mut log.burned);
            codec.float(&mut log.collider_scale);
            codec.float(&mut log.turn_height);
        }
    }

    fn is_valid(&self) -> bool {
        let is_turned = |rotation: Rotation| (rotation.length() - 1.0).abs() < 0.01;
        self.format == FORMAT
            && (self.current as usize) < self.seats.len()
            && Phase::from_number(self.phase).is_some()
            && Hint::from_number(self.hint).is_some()
            && (self.collapse).is_none_or(|collapse| collapse.culprit < self.seats.len())
            && self.held.as_ref().is_none_or(|held| {
                is_turned(held.rotation) && self.logs.get(held.log).is_some_and(Option::is_some)
            })
            && self.logs.iter().flatten().all(|log| {
                is_turned(log.pose.rotation)
                    && (crate::MIN_COLLIDER_SCALE..=1.0).contains(&log.collider_scale)
                    && (0.0..=1.0).contains(&log.heat)
                    && (0.0..1.0).contains(&log.burned)
            })
    }
}

impl Game {
    /// Everything about the campfire that the others need: about 2 kB.
    pub fn save(&self) -> Vec<u8> {
        let logs = self.logs.iter().enumerate().map(|(i, log)| {
            let body = self.world.bodies.get(log.body)?;
            let is_awake = body.is_dynamic() && !body.is_sleeping() && !self.is_resting(i, body);
            Some(SavedLog {
                pose: *body.position(),
                velocity: if is_awake {
                    body.linvel()
                } else {
                    Vector::ZERO
                },
                spin: if is_awake {
                    body.angvel()
                } else {
                    Vector::ZERO
                },
                is_awake,
                heat: log.burn.heat,
                burned: log.burn.burned,
                is_burning: log.burn.burning,
                in_fire: log.burn.in_fire,
                collider_scale: log.collider_scale,
                in_tower: log.in_tower,
                turn_height: log.turn_height,
            })
        });
        let mut save = Save {
            format: FORMAT,
            seed: self.seed,
            seats: self.seats.list.clone(),
            current: self.seats.current as u32,
            phase: self.turns.phase as u32,
            hint: self.turns.hint as u32,
            turns: self.turns.clone(),
            fire: [self.fire.level, self.fire.flare, self.fire.kindling],
            choosing_seconds: self.score.seconds,
            tower_height: self.score.tower_height,
            award: self.score.last,
            collapse: self.score.collapse,
            held: self.held.clone(),
            logs: logs.collect(),
        };
        let mut writer = Writer(Vec::new());
        save.exchange(&mut writer);
        writer.0
    }

    /// Takes over a campfire from another computer. Your seat, place and drunkenness stay
    /// your own, but a new fire makes everybody sober again. Returns false and changes
    /// nothing if it can't be read, such as from another version of the game.
    pub fn load(&mut self, bytes: &[u8]) -> bool {
        let mut reader = Reader {
            left: bytes,
            is_broken: false,
        };
        let mut save = Save::empty();
        save.logs = vec![None; self.logs.len()];
        save.exchange(&mut reader);
        if reader.is_broken || !reader.left.is_empty() || !save.is_valid() {
            return false;
        }

        let is_new_fire = save.seed != self.seed;
        // Ash can't be turned back into logs.
        let has_revived = (self.logs.iter().zip(&save.logs))
            .any(|(log, saved)| saved.is_some() && self.world.bodies.get(log.body).is_none());
        if is_new_fire || has_revived {
            let mut fresh = Self::unsettled(save.seed);
            fresh.seats.me = self.seats.me;
            fresh.keep_place(self);
            if !is_new_fire {
                fresh.drinking = std::mem::take(&mut self.drinking);
            }
            *self = fresh;
        }

        self.seats.list = save.seats;
        self.seats.current = save.current as usize;
        self.turns = Turns {
            phase: Phase::from_number(save.phase).unwrap_or(Phase::Grace),
            hint: Hint::from_number(save.hint).unwrap_or(Hint::None),
            ..save.turns
        };
        [self.fire.level, self.fire.flare, self.fire.kindling] = save.fire;
        self.score.seconds = save.choosing_seconds;
        self.score.tower_height = save.tower_height;
        self.score.last = save.award;
        self.score.collapse = save.collapse;
        // Nobody who comes back in the middle of their turn is still holding on.
        self.held = save.held.filter(|_| !self.is_my_turn());

        let is_watching = !self.is_my_turn() && !is_new_fire && !has_revived;
        for (i, saved) in save.logs.into_iter().enumerate() {
            let shown = self.log_pose(i);
            self.load_log(i, saved);
            if is_watching {
                // Glide there from where it's drawn now.
                self.logs[i].previous = shown;
            }
        }
        self.hits = Hits::default();
        self.accumulator = 0.0;
        self.since_load = 0.0;
        true
    }

    /// Logs in the pile can tremble a little for a long time, going nowhere.
    fn is_resting(&self, i: usize, body: &RigidBody) -> bool {
        !self.logs[i].in_tower
            && !in_pit(body.translation())
            && self.carried_log() != Some(i)
            && body.linvel().length() < RESTING_SPEED
            && body.angvel().length() < RESTING_SPIN
            && self.touching_wood(i).is_some()
    }

    fn load_log(&mut self, i: usize, saved: Option<SavedLog>) {
        let is_frozen = matches!(self.turns.phase, Phase::Waiting | Phase::Grace);
        let log = &mut self.logs[i];
        let Some(saved) = saved else {
            log.burn.burned = 1.0;
            log.burn.burning = false;
            self.world.remove_body(log.body);
            return;
        };
        log.burn.heat = saved.heat;
        log.burn.burned = saved.burned;
        log.burn.burning = saved.is_burning;
        log.burn.in_fire = saved.in_fire;
        log.in_tower = saved.in_tower;
        log.turn_height = saved.turn_height;
        log.previous = saved.pose;
        log.resting = saved.pose;
        let is_resized = log.collider_scale != saved.collider_scale;
        if is_resized {
            self.resize_collider(i, saved.collider_scale);
        }

        let Some(body) = self.world.bodies.get_mut(self.logs[i].body) else {
            return;
        };
        // The physics has yet to find out what leans on what, and lets a resting pile slip
        // while it does. So the pile holds still until someone takes a log, see `grab`.
        let is_parked = !saved.in_tower && !saved.is_awake && !in_pit(saved.pose.translation);
        let kind = if is_parked || saved.in_tower && is_frozen {
            RigidBodyType::Fixed
        } else {
            RigidBodyType::Dynamic
        };
        body.set_body_type(kind, saved.is_awake);
        body.set_position(saved.pose, saved.is_awake);
        body.set_linvel(saved.velocity, saved.is_awake);
        body.set_angvel(saved.spin, saved.is_awake);
        if !saved.is_awake && kind == RigidBodyType::Dynamic {
            body.sleep();
        }
    }
}

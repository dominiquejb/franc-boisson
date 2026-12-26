//! Game simulation. Knows nothing about the browser or rendering.

mod drinking;
mod fire;
mod hits;
mod layout;
mod log_shape;
mod player;
mod rng;
mod rules;
mod save;
mod score;
mod seats;
mod turns;

use drinking::Drinking;
use fire::{Burn, Fire};
pub use hits::Hit;
use hits::Hits;
pub use layout::{Prop, PropKind};
pub use log_shape::{LogShape, Surface};
use player::Player;
use rapier3d::parry::query::ShapeCastOptions;
use rapier3d::prelude::*;
use rng::Rng;
use rules::Benches;
pub use rules::Rules;
use score::Score;
pub use score::{Award, Collapse};
pub use seats::MAX_PLAYERS;
use seats::Seats;
use turns::Turns;
pub use turns::{Hint, Phase};

pub const TIMESTEP: f32 = 1.0 / 60.0;
/// Longest frame we try to catch up on, so a stalled tab doesn't spiral.
const MAX_FRAME: f32 = 0.1;
/// How far away a log can be picked up.
const REACH: f32 = 2.8;

const PILE_ROWS: usize = 6;
const PILE_COLUMNS: usize = 6;
/// New piles run until nothing moves this far in a second, or time runs out.
const SETTLED_DISTANCE: f32 = 0.001;
const MAX_SETTLE_SECONDS: usize = 30;

/// How quickly a held log closes the distance to the pointer, per second.
const HOLD_STIFFNESS: f32 = 14.0;
const HOLD_MAX_SPEED: f32 = 5.0;
const HOLD_MAX_SPIN: f32 = 9.0;
/// Higher than a log can be held.
const MAX_DROP: f32 = 10.0;
/// Held logs only heat up below this height, so one can be lined up above.
const FLAME_HEIGHT: f32 = 0.9;

/// How long a typical log burns. Bigger ones last longer.
const BURN_SECONDS: f32 = 180.0;
const TYPICAL_LOG_MASS: f32 = 3.0;
/// Colliders follow a shrinking log in steps, as rebuilding one isn't free.
const COLLIDER_SCALE_STEP: f32 = 0.05;
const MIN_COLLIDER_SCALE: f32 = 0.3;
/// How long a watcher takes to glide to the latest state, as those arrive about this often.
const WATCH_SECONDS: f32 = 0.1;

struct Log {
    body: RigidBodyHandle,
    shape: LogShape,
    previous: Pose,
    burn: Burn,
    burn_seconds: f32,
    collider_scale: f32,
    /// Part of the tower, as opposed to the pile or this turn's log.
    in_tower: bool,
    /// Height when the current turn began.
    turn_height: f32,
    /// Where the log was when it last moved noticeably.
    resting: Pose,
}

#[derive(Clone, Default)]
struct Held {
    log: usize,
    target: Vector,
    rotation: Rotation,
}

pub struct Game {
    seed: u32,
    world: PhysicsWorld,
    props: Vec<Prop>,
    logs: Vec<Log>,
    held: Option<Held>,
    fire: Fire,
    seats: Seats,
    turns: Turns,
    rules: Rules,
    benches: Benches,
    score: Score,
    drinking: Drinking,
    hits: Hits,
    player: Player,
    obstacles: Vec<layout::Obstacle>,
    spots: Vec<Vector>,
    ground: ColliderHandle,
    base: Vec<ColliderHandle>,
    cabin: Vec<ColliderHandle>,
    accumulator: f32,
    /// Seconds since another computer's state was loaded.
    since_load: f32,
}

impl Game {
    /// A new campfire for one player. Others can join.
    pub fn new(seed: u32) -> Self {
        let mut game = Self::unsettled(seed);
        game.settle_pile();
        game
    }

    /// Starts over with the same players and a new pile. The player after the one who
    /// lost begins.
    pub fn restart(&mut self, seed: u32) {
        let mut seats = std::mem::replace(&mut self.seats, Seats::alone());
        for seat in &mut seats.list {
            seat.points = 0;
        }
        seats.current = seats.next();
        let mut fresh = Self::new(seed);
        fresh.seats = seats;
        fresh.keep_place(self);
        *self = fresh;
        self.wait_for_benches();
    }

    /// Takes over what a new fire doesn't change.
    fn keep_place(&mut self, before: &mut Self) {
        std::mem::swap(&mut self.player, &mut before.player);
        self.benches = before.benches;
        self.set_rules(before.rules);
    }

    /// The pile hangs in the air, for when its logs are about to be put elsewhere.
    fn unsettled(seed: u32) -> Self {
        let mut rng = Rng::new(seed);
        let mut world = PhysicsWorld::default();
        world.integration_parameters.dt = TIMESTEP;
        // Reusing slightly stale contacts is faster, but keeps round logs
        // rocking in place forever, so a turn might never end.
        world.integration_parameters.contact_recycling = false;

        let ground = world.insert_collider(
            ColliderBuilder::cuboid(50.0, 0.5, 50.0)
                .translation(Vector::new(0.0, -0.5, 0.0))
                .friction(0.9),
            None,
        );
        let props = layout::props(&mut rng);
        let mut base = Vec::new();
        for prop in &props {
            let collider = world.insert_collider(prop.collider(), None);
            if prop.kind == PropKind::BurningLog {
                base.push(collider);
            }
        }
        let mut cabin = Vec::new();
        for (collider, is_wood) in layout::yard_colliders() {
            let collider = world.insert_collider(collider, None);
            if is_wood {
                cabin.push(collider);
            }
        }

        let mut logs = Vec::new();
        for row in 0..PILE_ROWS {
            for column in 0..PILE_COLUMNS {
                let across = (column as f32 + 0.5) / PILE_COLUMNS as f32 * 2.0 - 1.0;
                let position = layout::PILE_CENTER
                    + Vector::new(
                        across * (layout::PILE_HALF_WIDTH - 0.03),
                        0.15 + row as f32 * 0.27,
                        rng.range(-0.04, 0.04),
                    );
                let roll = Rotation::from_rotation_z(rng.range(0.0, std::f32::consts::TAU));
                let pose = Pose::from_parts(position, roll);
                let shape = LogShape::generate(&mut rng);
                let collider = ColliderBuilder::convex_hull(&shape.triangles)
                    .expect("log shapes always have volume")
                    .density(550.0)
                    .friction(0.8)
                    .restitution(0.05);
                let body = RigidBodyBuilder::dynamic()
                    .pose(pose)
                    .angular_damping(0.6)
                    .ccd_enabled(true);
                let (body, _) = world.insert(body, collider);
                logs.push(Log {
                    body,
                    shape,
                    previous: pose,
                    burn: Burn::default(),
                    burn_seconds: 0.0,
                    collider_scale: 1.0,
                    in_tower: false,
                    turn_height: 0.0,
                    resting: pose,
                });
            }
        }

        let mut game = Self {
            seed,
            world,
            props,
            logs,
            held: None,
            fire: Fire::new(),
            seats: Seats::alone(),
            turns: Turns::new(&Rules::default()),
            rules: Rules::default(),
            benches: Benches::default(),
            score: Score::default(),
            drinking: Drinking::default(),
            hits: Hits::default(),
            player: Player::new(),
            obstacles: layout::obstacles(),
            spots: layout::spots(),
            ground,
            base,
            cabin,
            accumulator: 0.0,
            since_load: f32::INFINITY,
        };
        for log in &mut game.logs {
            let mass = game.world.bodies[log.body].mass();
            log.burn_seconds = BURN_SECONDS * (mass / TYPICAL_LOG_MASS).clamp(0.6, 1.6);
        }
        game
    }

    fn settle_pile(&mut self) {
        for _ in 0..MAX_SETTLE_SECONDS {
            let before: Vec<Vector> = self.log_positions().collect();
            for _ in 0..60 {
                self.step_physics();
            }
            if self
                .log_positions()
                .zip(before)
                .all(|(now, then)| now.distance(then) < SETTLED_DISTANCE)
            {
                return;
            }
        }
    }

    fn log_positions(&self) -> impl Iterator<Item = Vector> {
        self.logs
            .iter()
            .filter_map(|log| Some(self.world.bodies.get(log.body)?.translation()))
    }

    pub fn props(&self) -> &[Prop] {
        &self.props
    }

    pub fn log_count(&self) -> usize {
        self.logs.len()
    }

    pub fn log_shape(&self, log: usize) -> &LogShape {
        &self.logs[log].shape
    }

    /// Which pile of logs this is.
    pub fn seed(&self) -> u32 {
        self.seed
    }

    /// Advances by a rendered frame's duration, in fixed steps. When it's someone else's
    /// turn, the campfire only changes through `load`.
    pub fn advance(&mut self, frame_seconds: f32) {
        self.accumulator += frame_seconds.clamp(0.0, MAX_FRAME);
        self.since_load += frame_seconds.max(0.0);
        while self.accumulator >= TIMESTEP {
            self.accumulator -= TIMESTEP;
            if self.is_my_turn() {
                self.step_physics();
                self.listen_for_hits();
                self.step_fire();
                self.step_turn();
            }
            self.drinking.step(TIMESTEP);
        }
    }

    /// Pose of a log blended between the last two steps, for smooth rendering.
    pub fn log_pose(&self, log: usize) -> Pose {
        let log = &self.logs[log];
        let Some(body) = self.world.bodies.get(log.body) else {
            return log.previous;
        };
        let current = body.position();
        let t = if self.is_my_turn() {
            self.accumulator / TIMESTEP
        } else {
            (self.since_load / WATCH_SECONDS).min(1.0)
        };
        Pose::from_parts(
            log.previous.translation.lerp(current.translation, t),
            log.previous.rotation.slerp(current.rotation, t),
        )
    }

    /// Size relative to the fresh log. Zero once it has burned away.
    pub fn log_scale(&self, log: usize) -> f32 {
        self.logs[log].burn.scale()
    }

    /// How hot a log is: 0 cold, 1 ready to catch or burning steadily.
    pub fn log_heat(&self, log: usize) -> f32 {
        self.logs[log].burn.heat
    }

    pub fn log_is_burning(&self, log: usize) -> bool {
        self.logs[log].burn.burning
    }

    /// Fraction of a log used up, from 0 to 1.
    pub fn log_burned(&self, log: usize) -> f32 {
        self.logs[log].burn.burned
    }

    /// Sustained size of the campfire. 1 is a healthy fire.
    pub fn fire_level(&self) -> f32 {
        self.fire.level
    }

    /// Brief burst on top of the level, from 0 to 1.
    pub fn fire_flare(&self) -> f32 {
        self.fire.flare
    }

    /// The log a ray hits first, if it is within reach and may be taken.
    /// Logs already in the tower have to stay there, and it has to be your turn, on your feet.
    pub fn pick(&self, origin: Vector, direction: Vector) -> Option<usize> {
        if !self.may_take_logs() {
            return None;
        }
        let ray = Ray::new(origin, direction.normalize_or_zero());
        let (collider, _) = self
            .world
            .cast_ray(&ray, REACH, true, QueryFilter::default())?;
        let body = self.world.colliders[collider].parent()?;
        self.logs
            .iter()
            .position(|log| log.body == body && !log.in_tower)
    }

    /// Not while the others still have to sit down, nor from a bench.
    fn may_take_logs(&self) -> bool {
        self.is_my_turn() && self.phase() != Phase::Waiting && self.spot().is_none()
    }

    pub fn grab(&mut self, log: usize) {
        if self.logs[log].in_tower || !self.may_take_logs() {
            return;
        }
        if let Some(body) = self.world.bodies.get(self.logs[log].body) {
            self.held = Some(Held {
                log,
                target: body.translation(),
                rotation: *body.rotation(),
            });
            // After a turn was passed on, the pile is held still until now.
            for log in self.logs.iter().filter(|log| !log.in_tower) {
                if let Some(body) = self.world.bodies.get_mut(log.body) {
                    body.set_body_type(RigidBodyType::Dynamic, true);
                }
            }
        }
    }

    /// The log in your own hands.
    pub fn held_log(&self) -> Option<usize> {
        self.carried_log().filter(|_| self.is_my_turn())
    }

    /// The log in the hands of whoever's turn it is.
    pub fn carried_log(&self) -> Option<usize> {
        self.held.as_ref().map(|held| held.log)
    }

    /// Sets where the held log is pulled to, and which way round.
    pub fn move_held(&mut self, target: Vector, rotation: Rotation) {
        if self.is_my_turn()
            && let Some(held) = &mut self.held
            && target.is_finite()
            && rotation.is_finite()
        {
            held.target = Vector::new(target.x, target.y.max(0.1), target.z);
            held.rotation = rotation.normalize();
        }
    }

    /// How far the held log would fall, straight down, before touching something.
    pub fn held_drop(&self) -> Option<f32> {
        let body = self.logs[self.held_log()?].body;
        let rigid = self.world.bodies.get(body)?;
        let options = ShapeCastOptions {
            // Something it's sliding along isn't something it will land on.
            stop_at_penetration: false,
            ..ShapeCastOptions::with_max_time_of_impact(MAX_DROP)
        };
        let (_, hit) = self.world.cast_shape(
            rigid.position(),
            -Vector::Y,
            self.world.colliders[rigid.colliders()[0]].shape(),
            options,
            QueryFilter::default().exclude_rigid_body(body),
        )?;
        Some(hit.time_of_impact)
    }

    /// Lets go. The log keeps its velocity, so a flick throws it.
    pub fn release(&mut self) {
        if self.is_my_turn() {
            self.held = None;
        }
    }

    /// Moves the player by a horizontal offset.
    pub fn walk(&mut self, x: f32, z: f32) {
        self.player.walk(x, z, &self.obstacles);
    }

    /// Where the player's feet are.
    pub fn player_position(&self) -> Vector {
        self.player.position
    }

    fn step_physics(&mut self) {
        for log in &mut self.logs {
            if let Some(body) = self.world.bodies.get(log.body) {
                log.previous = *body.position();
            }
        }
        if let Some(held) = &self.held {
            // Steering by velocity rather than position keeps the held log
            // colliding with everything else.
            let body = &mut self.world.bodies[self.logs[held.log].body];
            let pull = (held.target - body.translation()) * HOLD_STIFFNESS;
            body.set_linvel(pull.clamp_length_max(HOLD_MAX_SPEED), true);
            let mut turn = held.rotation * body.rotation().inverse();
            if turn.w < 0.0 {
                turn = -turn;
            }
            let spin = turn.to_scaled_axis() * HOLD_STIFFNESS;
            body.set_angvel(spin.clamp_length_max(HOLD_MAX_SPIN), true);
        }
        self.world.step();
    }

    fn step_fire(&mut self) {
        let burn_speed = self.turns.burn_speed();
        let held = self.held_log();
        let mut burning_in_pit = 0;
        let mut shrunk = Vec::new();
        for (i, log) in self.logs.iter_mut().enumerate() {
            let Some(body) = self.world.bodies.get(log.body) else {
                continue;
            };
            let position = body.translation();
            let in_fire = fire::in_pit(position) && (held != Some(i) || position.y < FLAME_HEIGHT);
            let burn_rate = burn_speed / log.burn_seconds;
            log.burn.step(in_fire, burn_rate, &mut self.fire, TIMESTEP);

            if log.burn.is_ash() {
                self.world.remove_body(log.body);
                if held == Some(i) {
                    self.held = None;
                }
                continue;
            }
            burning_in_pit += usize::from(log.burn.burning && in_fire);

            let scale = log.burn.scale().max(MIN_COLLIDER_SCALE);
            if log.collider_scale - scale >= COLLIDER_SCALE_STEP {
                shrunk.push((i, scale));
            }
        }
        self.fire.step(burning_in_pit, TIMESTEP);
        for (i, scale) in shrunk {
            self.resize_collider(i, scale);
            // Whatever was resting on it has to settle again.
            self.world.wake_up(self.logs[i].body, true);
        }
    }

    fn resize_collider(&mut self, log: usize, scale: f32) {
        let log = &mut self.logs[log];
        log.collider_scale = scale;
        let points: Vec<Vector> = log.shape.triangles.iter().map(|&p| p * scale).collect();
        if let Some(body) = self.world.bodies.get(log.body)
            && let Some(shape) = SharedShape::convex_hull(&points)
        {
            self.world.colliders[body.colliders()[0]].set_shape(shape);
        }
    }
}

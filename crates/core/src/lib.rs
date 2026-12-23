//! Game simulation. Knows nothing about the browser or rendering.

mod fire;
mod layout;
mod log_shape;
mod rng;

use fire::{Burn, Fire};
pub use layout::{Prop, PropKind};
pub use log_shape::{LogShape, Surface};
use rapier3d::prelude::*;
use rng::Rng;

pub const TIMESTEP: f32 = 1.0 / 60.0;
/// Longest frame we try to catch up on, so a stalled tab doesn't spiral.
const MAX_FRAME: f32 = 0.1;
const REACH: f32 = 8.0;

const PILE_ROWS: usize = 6;
const PILE_COLUMNS: usize = 6;
const SETTLE_STEPS: usize = 300;

/// How quickly a held log closes the distance to the pointer, per second.
const HOLD_STIFFNESS: f32 = 14.0;
const HOLD_MAX_SPEED: f32 = 7.0;

/// How long a typical log burns. Bigger ones last longer.
const BURN_SECONDS: f32 = 45.0;
const TYPICAL_LOG_MASS: f32 = 3.0;
/// Colliders follow a shrinking log in steps, as rebuilding one isn't free.
const COLLIDER_SCALE_STEP: f32 = 0.05;
const MIN_COLLIDER_SCALE: f32 = 0.3;

struct Log {
    body: RigidBodyHandle,
    shape: LogShape,
    previous: Pose,
    burn: Burn,
    burn_seconds: f32,
    collider_scale: f32,
}

struct Held {
    log: usize,
    target: Vector,
}

pub struct Game {
    world: PhysicsWorld,
    props: Vec<Prop>,
    logs: Vec<Log>,
    held: Option<Held>,
    fire: Fire,
    accumulator: f32,
}

impl Game {
    pub fn new(seed: u32) -> Self {
        let mut rng = Rng::new(seed);
        let mut world = PhysicsWorld::default();
        world.integration_parameters.dt = TIMESTEP;

        world.insert_collider(
            ColliderBuilder::cuboid(50.0, 0.5, 50.0)
                .translation(Vector::new(0.0, -0.5, 0.0))
                .friction(0.9),
            None,
        );
        let props = layout::props(&mut rng);
        for prop in &props {
            world.insert_collider(prop.collider(), None);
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
                });
            }
        }

        let mut game = Self {
            world,
            props,
            logs,
            held: None,
            fire: Fire::new(),
            accumulator: 0.0,
        };
        for _ in 0..SETTLE_STEPS {
            game.step_physics();
        }
        for log in &mut game.logs {
            let mass = game.world.bodies[log.body].mass();
            log.burn_seconds = BURN_SECONDS * (mass / TYPICAL_LOG_MASS).clamp(0.6, 1.6);
        }
        game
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

    /// Advances by a rendered frame's duration, in fixed steps.
    pub fn advance(&mut self, frame_seconds: f32) {
        self.accumulator += frame_seconds.clamp(0.0, MAX_FRAME);
        while self.accumulator >= TIMESTEP {
            self.accumulator -= TIMESTEP;
            self.step_physics();
            self.step_fire();
        }
    }

    /// Pose of a log blended between the last two steps, for smooth rendering.
    pub fn log_pose(&self, log: usize) -> Pose {
        let log = &self.logs[log];
        let Some(body) = self.world.bodies.get(log.body) else {
            return log.previous;
        };
        let current = body.position();
        let t = self.accumulator / TIMESTEP;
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

    /// The first log hit by a ray, unless something else is in the way.
    pub fn pick(&self, origin: Vector, direction: Vector) -> Option<usize> {
        let ray = Ray::new(origin, direction.normalize_or_zero());
        let (collider, _) = self
            .world
            .cast_ray(&ray, REACH, true, QueryFilter::default())?;
        let body = self.world.colliders[collider].parent()?;
        self.logs.iter().position(|log| log.body == body)
    }

    pub fn grab(&mut self, log: usize) {
        if let Some(body) = self.world.bodies.get(self.logs[log].body) {
            let target = body.translation();
            self.held = Some(Held { log, target });
        }
    }

    /// Moves the point the held log is pulled towards.
    pub fn move_held(&mut self, target: Vector) {
        if let Some(held) = &mut self.held
            && target.is_finite()
        {
            held.target = Vector::new(target.x, target.y.max(0.1), target.z);
        }
    }

    /// Lets go. The log keeps its velocity, so a flick throws it.
    pub fn release(&mut self) {
        self.held = None;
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
            body.set_angvel(body.angvel() * 0.85, true);
        }
        self.world.step();
    }
    fn step_fire(&mut self) {
        let mut burning_in_pit = 0;
        for (i, log) in self.logs.iter_mut().enumerate() {
            let Some(body) = self.world.bodies.get(log.body) else {
                continue;
            };
            let in_pit = fire::in_pit(body.translation());
            log.burn
                .step(in_pit, log.burn_seconds, &mut self.fire, TIMESTEP);

            if log.burn.is_ash() {
                self.world.remove_body(log.body);
                if self.held.as_ref().is_some_and(|held| held.log == i) {
                    self.held = None;
                }
                continue;
            }
            burning_in_pit += usize::from(log.burn.burning && in_pit);

            let scale = log.burn.scale().max(MIN_COLLIDER_SCALE);
            if log.collider_scale - scale >= COLLIDER_SCALE_STEP {
                let points: Vec<Vector> = log.shape.triangles.iter().map(|&p| p * scale).collect();
                if let Some(shape) = SharedShape::convex_hull(&points) {
                    self.world.colliders[body.colliders()[0]].set_shape(shape);
                    // Whatever was resting on it has to settle again.
                    self.world.wake_up(log.body, true);
                }
                log.collider_scale = scale;
            }
        }
        self.fire.step(burning_in_pit, TIMESTEP);
    }
}

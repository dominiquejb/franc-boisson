//! Game simulation. Knows nothing about the browser or rendering.

mod layout;
mod log_shape;
mod rng;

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

struct Log {
    body: RigidBodyHandle,
    shape: LogShape,
    previous: Pose,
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
                });
            }
        }

        let mut game = Self {
            world,
            props,
            logs,
            held: None,
            accumulator: 0.0,
        };
        for _ in 0..SETTLE_STEPS {
            game.step();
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
            self.step();
        }
    }

    /// Pose of a log blended between the last two steps, for smooth rendering.
    pub fn log_pose(&self, log: usize) -> Pose {
        let log = &self.logs[log];
        let current = self.world.bodies[log.body].position();
        let t = self.accumulator / TIMESTEP;
        Pose::from_parts(
            log.previous.translation.lerp(current.translation, t),
            log.previous.rotation.slerp(current.rotation, t),
        )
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
        let target = self.world.bodies[self.logs[log].body].translation();
        self.held = Some(Held { log, target });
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

    fn step(&mut self) {
        for log in &mut self.logs {
            log.previous = *self.world.bodies[log.body].position();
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
}

//! Fixed scenery around the fire. Defined once here so what is drawn always
//! matches what logs collide with. The fire is at the origin, Y is up, and the
//! player sits on the +Z bench.

use crate::rng::Rng;
use rapier3d::prelude::*;
use std::f32::consts::TAU;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum PropKind {
    /// `size.x` is the radius.
    Stone = 0,
    /// `size` holds half extents.
    Bench = 1,
    /// Cylinder along local Y: `size.x` radius, `size.y` half height.
    Stake = 2,
    /// Same as `Stake`, but burning in the fire.
    BurningLog = 3,
}

pub struct Prop {
    pub kind: PropKind,
    pub pose: Pose,
    pub size: Vector,
}

impl Prop {
    pub fn collider(&self) -> ColliderBuilder {
        let s = self.size;
        match self.kind {
            PropKind::Stone => ColliderBuilder::ball(s.x),
            PropKind::Bench => ColliderBuilder::cuboid(s.x, s.y, s.z),
            PropKind::Stake | PropKind::BurningLog => ColliderBuilder::cylinder(s.y, s.x),
        }
        .position(self.pose)
        .friction(0.9)
    }
}

pub const PILE_CENTER: Vector = Vector::new(2.1, 0.0, -0.9);
pub const PILE_HALF_WIDTH: f32 = 0.7;

const BASE_LOG_RADIUS: f32 = 0.085;
const BASE_SPACING: f32 = 0.16;

const BENCH_HALF: Vector = Vector::new(0.75, 0.0, 0.18);
const BENCH_RADIUS: f32 = 2.4;
const BENCH_ANGLES_DEG: [f32; 4] = [90.0, 165.0, 225.0, 285.0];

pub fn props(rng: &mut Rng) -> Vec<Prop> {
    let mut props = Vec::new();
    let mut add = |kind, position: Vector, rotation: Rotation, size: Vector| {
        props.push(Prop {
            kind,
            pose: Pose::from_parts(position, rotation),
            size,
        })
    };

    let stones = 13;
    for i in 0..stones {
        let angle = TAU * i as f32 / stones as f32;
        let r = rng.range(0.12, 0.16);
        let at = Vector::new(0.62 * angle.cos(), r * 0.55, 0.62 * angle.sin());
        let turn = Rotation::from_rotation_y(rng.range(0.0, TAU));
        add(PropKind::Stone, at, turn, Vector::splat(r));
    }

    // Two charred logs lying side by side, which the tower is built on.
    for z in [-BASE_SPACING, BASE_SPACING] {
        let along_x = Rotation::from_rotation_z(std::f32::consts::FRAC_PI_2);
        let at = Vector::new(0.0, BASE_LOG_RADIUS, z);
        let size = Vector::new(BASE_LOG_RADIUS, 0.36, 0.0);
        add(PropKind::BurningLog, at, along_x, size);
    }

    for degrees in BENCH_ANGLES_DEG {
        let (center, turn) = bench_pose(degrees);
        let mut part = |offset: Vector, size| {
            add(PropKind::Bench, center + turn * offset, turn, size);
        };
        part(
            Vector::new(0.0, 0.42, 0.0),
            Vector::new(BENCH_HALF.x, 0.05, BENCH_HALF.z),
        );
        for x in [-0.5, 0.5] {
            part(Vector::new(x, 0.185, 0.0), Vector::new(0.09, 0.185, 0.14));
        }
    }

    for x in [-1.0, 1.0] {
        for z in [-0.17, 0.17] {
            let radius = 0.03;
            let offset = Vector::new(x * (PILE_HALF_WIDTH + radius), 0.6, z);
            let size = Vector::new(radius, 0.6, 0.0);
            add(
                PropKind::Stake,
                PILE_CENTER + offset,
                Rotation::IDENTITY,
                size,
            );
        }
    }
    props
}

fn bench_pose(degrees: f32) -> (Vector, Rotation) {
    let angle = degrees.to_radians();
    let center = Vector::new(angle.cos(), 0.0, angle.sin()) * BENCH_RADIUS;
    // Local Z points away from the fire.
    let turn = Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2 - angle);
    (center, turn)
}

/// A box on the ground that the player can't walk through.
pub struct Obstacle {
    center: Vector,
    turn: Rotation,
    half: Vector,
}

pub fn obstacles() -> Vec<Obstacle> {
    let mut obstacles: Vec<Obstacle> = BENCH_ANGLES_DEG
        .into_iter()
        .map(|degrees| {
            let (center, turn) = bench_pose(degrees);
            Obstacle {
                center,
                turn,
                half: BENCH_HALF,
            }
        })
        .collect();
    obstacles.push(Obstacle {
        center: PILE_CENTER,
        turn: Rotation::IDENTITY,
        half: Vector::new(PILE_HALF_WIDTH + 0.06, 0.0, 0.33),
    });
    obstacles
}

impl Obstacle {
    /// Nearest place to `position` where a circle of `radius` doesn't overlap.
    pub fn push_out(&self, position: Vector, radius: f32) -> Vector {
        let mut local = self.turn.inverse() * (position - self.center);
        let nearest = local.clamp(-self.half, self.half);
        let gap = Vector::new(local.x - nearest.x, 0.0, local.z - nearest.z);
        let distance = gap.length();
        if distance >= radius {
            return position;
        }
        if distance > 1e-5 {
            local = nearest + gap * (radius / distance);
        } else if self.half.x - local.x.abs() < self.half.z - local.z.abs() {
            local.x = (self.half.x + radius).copysign(local.x);
        } else {
            local.z = (self.half.z + radius).copysign(local.z);
        }
        let out = self.center + self.turn * local;
        Vector::new(out.x, position.y, out.z)
    }
}

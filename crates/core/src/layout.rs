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

    for i in 0..5 {
        let turn = Rotation::from_rotation_y(TAU * i as f32 / 5.0 + 0.3);
        let rotation = turn * Rotation::from_rotation_x(-0.75);
        let at = turn * Vector::new(0.0, 0.2, 0.19);
        let size = Vector::new(rng.range(0.045, 0.06), 0.27, 0.0);
        add(PropKind::BurningLog, at, rotation, size);
    }

    for degrees in BENCH_ANGLES_DEG {
        let angle = degrees.to_radians();
        let center = Vector::new(angle.cos(), 0.0, angle.sin()) * BENCH_RADIUS;
        // Local Z points away from the fire.
        let turn = Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2 - angle);
        let mut part = |offset: Vector, size| {
            add(PropKind::Bench, center + turn * offset, turn, size);
        };
        part(Vector::new(0.0, 0.42, 0.0), Vector::new(0.75, 0.05, 0.18));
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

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
    /// `size` holds half extents.
    Cooler = 4,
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
            PropKind::Bench | PropKind::Cooler => ColliderBuilder::cuboid(s.x, s.y, s.z),
            PropKind::Stake | PropKind::BurningLog => ColliderBuilder::cylinder(s.y, s.x),
        }
        .position(self.pose)
        .friction(0.9)
    }
}

pub const PILE_CENTER: Vector = Vector::new(2.1, 0.0, -0.9);
pub const PILE_HALF_WIDTH: f32 = 0.7;

/// The beer cooler, past the end of the log pile. Its front is local +Z. The size
/// matches src/scene/cooler.ts.
const COOLER_CENTER: Vector = Vector::new(3.65, 0.0, -0.95);
const COOLER_TURN: f32 = -0.2;
const COOLER_HALF: Vector = Vector::new(0.6, 0.335, 0.31);

const BASE_LOG_RADIUS: f32 = 0.085;
const BASE_SPACING: f32 = 0.16;

/// From the middle to the front.
pub const BENCH_DEPTH: f32 = BENCH_HALF.z;
/// How far from the middle of a bench people sit.
const SPOT_OFFSET: f32 = 0.36;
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

    add(
        PropKind::Cooler,
        COOLER_CENTER + Vector::Y * COOLER_HALF.y,
        Rotation::from_rotation_y(COOLER_TURN),
        COOLER_HALF,
    );
    props
}

/// Two places to sit on every bench, on the ground below them.
pub fn spots() -> Vec<Vector> {
    BENCH_ANGLES_DEG
        .into_iter()
        .flat_map(|degrees| {
            let (center, turn) = bench_pose(degrees);
            [-SPOT_OFFSET, SPOT_OFFSET].map(|x| center + turn * Vector::new(x, 0.0, 0.0))
        })
        .collect()
}

fn bench_pose(degrees: f32) -> (Vector, Rotation) {
    let angle = degrees.to_radians();
    let center = Vector::new(angle.cos(), 0.0, angle.sin()) * BENCH_RADIUS;
    // Local Z points away from the fire.
    let turn = Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2 - angle);
    (center, turn)
}

/// The cabin's place. It faces the fire, and the cars are parked to its right.
/// Matches `CABIN` in src/scene/surroundings.ts.
const YARD: Vector = Vector::new(-8.5, 0.0, -11.0);
/// Where the player may walk around the cabin and cars, from the cabin: left,
/// right, and behind. It reaches forward to the fire. Matches `WALKABLE` in
/// src/scene/surroundings.ts, which keeps trees out of it.
const YARD_LEFT: f32 = -5.0;
const YARD_RIGHT: f32 = 12.7;
const YARD_BACK: f32 = -6.0;
/// How far from the fire the player may go in other directions.
const CAMP_RADIUS: f32 = 7.0;

/// The cabin, then the cars, from the cabin: middle, turn and half size. Matches
/// src/scene/surroundings.ts and src/scene/cars.ts.
const YARD_OBSTACLES: [([f32; 2], f32, [f32; 2]); 4] = [
    ([0.0, 0.0], 0.0, [2.7, 2.0]),
    ([4.7, 0.3], 0.1, [0.97, 2.34]),
    ([7.35, 0.0], -0.05, [0.86, 2.04]),
    ([10.0, -0.4], 0.07, [0.9, 2.59]),
];

/// Something in the yard that logs bounce off: a side view of [forward, up] points, which
/// may not have hollows, stretched to both sides.
struct Solid {
    /// Which of `YARD_OBSTACLES` it belongs to.
    at: usize,
    half_width: f32,
    outline: &'static [[f32; 2]],
}

/// The cabin's walls and roof, then each car's body and windows, and the Civic's wing. Matches
/// src/scene/surroundings.ts and each car's own file in src/scene. They all reach the
/// ground, so that nothing rolls under a car for good.
const SOLIDS: [Solid; 9] = [
    Solid {
        at: 0,
        half_width: 2.65,
        outline: &[[-1.94, 0.0], [1.94, 0.0], [1.94, 2.4], [-1.94, 2.4]],
    },
    Solid {
        at: 0,
        half_width: 2.9,
        outline: &[[-2.3, 2.4], [2.3, 2.4], [0.0, 4.1]],
    },
    Solid {
        at: 1,
        half_width: 0.91,
        outline: &[
            [-2.3, 0.0],
            [2.3, 0.0],
            [2.32, 0.58],
            [1.86, 0.77],
            [1.0, 0.92],
            [-2.2, 1.04],
        ],
    },
    Solid {
        at: 1,
        half_width: 0.7,
        outline: &[[-1.7, 1.0], [1.0, 0.9], [0.1, 1.36], [-0.7, 1.36]],
    },
    Solid {
        at: 2,
        half_width: 0.85,
        outline: &[
            [-2.0, 0.0],
            [2.0, 0.0],
            [2.03, 0.52],
            [1.93, 0.66],
            [0.85, 0.9],
            [-1.9, 0.9],
            [-2.03, 0.55],
        ],
    },
    Solid {
        at: 2,
        half_width: 0.68,
        outline: &[
            [-1.9, 0.88],
            [0.8, 0.88],
            [0.05, 1.28],
            [-0.5, 1.34],
            [-1.47, 1.27],
        ],
    },
    Solid {
        at: 2,
        half_width: 0.62,
        outline: &[[-1.4, 1.25], [-1.4, 1.43], [-1.69, 1.48], [-1.69, 1.1]],
    },
    Solid {
        at: 3,
        half_width: 0.87,
        outline: &[
            [-2.55, 0.0],
            [2.55, 0.0],
            [2.58, 0.75],
            [2.42, 1.03],
            [1.2, 1.21],
            [-2.46, 1.22],
        ],
    },
    Solid {
        at: 3,
        half_width: 0.7,
        outline: &[
            [-0.59, 1.2],
            [1.1, 1.2],
            [0.5, 1.65],
            [0.03, 1.72],
            [-0.43, 1.69],
        ],
    },
];

/// The Beau bouleau, where the trees begin. Matches `BIRCH` in src/scene/birch.ts. Only
/// players bump into it: one more solid for logs changes how every pile settles.
const BIRCH: Vector = Vector::new(-14.45, 0.0, -10.2);
/// A little less than the foot of its trunk, as it's square to the player.
const BIRCH_HALF: Vector = Vector::new(0.18, 0.0, 0.18);

/// What logs collide with in the yard, and whether it's made of wood.
pub fn yard_colliders() -> impl Iterator<Item = (ColliderBuilder, bool)> {
    SOLIDS.iter().map(|solid| {
        let ([x, z], own_turn, _) = YARD_OBSTACLES[solid.at];
        let points: Vec<Vector> = solid
            .outline
            .iter()
            .flat_map(|&[z, y]| [-1.0, 1.0].map(|side| Vector::new(side * solid.half_width, y, z)))
            .collect();
        let turn = yard_turn();
        let pose = Pose::from_parts(
            YARD + turn * Vector::new(x, 0.0, z),
            turn * Rotation::from_rotation_y(own_turn),
        );
        let collider = ColliderBuilder::convex_hull(&points)
            .expect("outlines always have volume")
            .position(pose)
            .friction(0.6);
        (collider, solid.at == 0)
    })
}

fn yard_turn() -> Rotation {
    Rotation::from_rotation_y((-YARD.x).atan2(-YARD.z))
}

/// Nearest place to `position` where the player is allowed.
pub fn keep_in_bounds(position: Vector) -> Vector {
    let distance = position.length();
    if distance <= CAMP_RADIUS {
        return position;
    }
    let turn = yard_turn();
    let local = turn.inverse() * (position - YARD);
    let min = Vector::new(YARD_LEFT, 0.0, YARD_BACK);
    let max = Vector::new(YARD_RIGHT, 0.0, YARD.length());
    let in_yard = YARD + turn * local.clamp(min, max);
    let in_camp = position * (CAMP_RADIUS / distance);
    let nearest = if in_yard.distance(position) < in_camp.distance(position) {
        in_yard
    } else {
        in_camp
    };
    Vector::new(nearest.x, position.y, nearest.z)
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
    obstacles.push(Obstacle {
        center: COOLER_CENTER,
        turn: Rotation::from_rotation_y(COOLER_TURN),
        half: COOLER_HALF,
    });
    let turn = yard_turn();
    obstacles.extend(
        YARD_OBSTACLES.map(|([x, z], own_turn, [half_x, half_z])| Obstacle {
            center: YARD + turn * Vector::new(x, 0.0, z),
            turn: turn * Rotation::from_rotation_y(own_turn),
            half: Vector::new(half_x, 0.0, half_z),
        }),
    );
    obstacles.push(Obstacle {
        center: BIRCH,
        turn: Rotation::from_rotation_y(BIRCH.x.atan2(BIRCH.z)),
        half: BIRCH_HALF,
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

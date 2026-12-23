//! Procedural firewood. Every log is a slightly irregular prism along Z.

use crate::rng::Rng;
use rapier3d::prelude::Vector;
use std::f32::consts::{FRAC_PI_2, PI, TAU};

/// What a surface is made of, so the renderer can colour it.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Surface {
    Bark = 0,
    Split = 1,
    End = 2,
}

pub struct LogShape {
    /// Triangle list: three consecutive points per triangle, wound outwards.
    pub triangles: Vec<Vector>,
    /// One entry per triangle.
    pub surfaces: Vec<Surface>,
}

const RINGS: usize = 4;

impl LogShape {
    pub fn generate(rng: &mut Rng) -> Self {
        let length = rng.range(0.42, 0.66);
        let (profile, sides) = cross_section(rng);

        // Each ring is the profile with its own scale and offset, which gives
        // the log a taper and a slight bend.
        let rings: Vec<Vec<Vector>> = (0..RINGS)
            .map(|ring| {
                let z = (ring as f32 / (RINGS - 1) as f32 - 0.5) * length;
                let scale = rng.range(0.9, 1.06);
                let (dx, dy) = (rng.range(-0.006, 0.006), rng.range(-0.006, 0.006));
                profile
                    .iter()
                    .map(|&(x, y)| Vector::new(x * scale + dx, y * scale + dy, z))
                    .collect()
            })
            .collect();

        let mut shape = Self {
            triangles: Vec::new(),
            surfaces: Vec::new(),
        };
        let count = profile.len();
        for pair in rings.windows(2) {
            for i in 0..count {
                let j = (i + 1) % count;
                let (a, b, c, d) = (pair[0][i], pair[0][j], pair[1][j], pair[1][i]);
                shape.push([a, b, c], sides[i]);
                shape.push([a, c, d], sides[i]);
            }
        }
        for (ring, outward) in [(&rings[RINGS - 1], true), (&rings[0], false)] {
            let center = ring.iter().copied().sum::<Vector>() / count as f32;
            for i in 0..count {
                let (a, b) = (ring[i], ring[(i + 1) % count]);
                let (a, b) = if outward { (a, b) } else { (b, a) };
                shape.push([center, a, b], Surface::End);
            }
        }
        shape
    }

    fn push(&mut self, triangle: [Vector; 3], surface: Surface) {
        self.triangles.extend(triangle);
        self.surfaces.push(surface);
    }
}

/// Counter-clockwise outline centred on the origin, plus the surface of the
/// side that starts at each point.
fn cross_section(rng: &mut Rng) -> (Vec<(f32, f32)>, Vec<Surface>) {
    let pick = rng.unit();
    let (arc, radius, segments) = if pick < 0.4 {
        (TAU, rng.range(0.055, 0.09), 11)
    } else if pick < 0.65 {
        (PI, rng.range(0.085, 0.115), 7)
    } else {
        (rng.range(0.8, 1.15) * FRAC_PI_2, rng.range(0.12, 0.16), 5)
    };
    let whole = arc == TAU;

    let point_count = if whole { segments } else { segments + 1 };
    let mut points: Vec<(f32, f32)> = (0..point_count)
        .map(|i| {
            let angle = arc * i as f32 / segments as f32;
            let r = radius * rng.range(0.92, 1.05);
            (r * angle.cos(), r * angle.sin())
        })
        .collect();
    let mut sides = vec![Surface::Bark; points.len()];
    if !whole {
        // Close through the heart of the trunk, leaving two split faces.
        *sides.last_mut().unwrap() = Surface::Split;
        points.push((0.0, -0.004));
        sides.push(Surface::Split);
    }

    let n = points.len() as f32;
    let cx = points.iter().map(|p| p.0).sum::<f32>() / n;
    let cy = points.iter().map(|p| p.1).sum::<f32>() / n;
    for p in &mut points {
        *p = (p.0 - cx, p.1 - cy);
    }
    (points, sides)
}

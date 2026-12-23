//! How logs burn and how the campfire responds.

use rapier3d::prelude::Vector;

/// Logs whose centre is inside this cylinder are in the fire.
const PIT_RADIUS: f32 = 0.6;
const PIT_HEIGHT: f32 = 0.9;

/// Seconds for a cold log to catch in a fire at level 1.
const IGNITE_SECONDS: f32 = 3.0;
/// Seconds for a burning log to go out once taken off the fire.
const COOL_SECONDS: f32 = 8.0;

/// The coals never quite die, so the fire can always be brought back.
const COALS_LEVEL: f32 = 0.45;
/// The fire starts at level 1 on kindling that burns off over this long.
const KINDLING_SECONDS: f32 = 90.0;
const LEVEL_PER_LOG: f32 = 0.3;
const MAX_LEVEL: f32 = 1.8;
/// How quickly the fire follows its fuel, per second.
const LEVEL_RESPONSE: f32 = 0.8;

const LAND_FLARE: f32 = 0.35;
const IGNITE_FLARE: f32 = 0.6;
const FLARE_DECAY: f32 = 1.4;

pub fn in_pit(position: Vector) -> bool {
    position.x.hypot(position.z) < PIT_RADIUS && position.y < PIT_HEIGHT
}

pub struct Fire {
    /// Sustained size of the fire. 1 is a healthy campfire.
    pub level: f32,
    /// Short-lived burst on top of the level.
    pub flare: f32,
    kindling: f32,
}

impl Fire {
    pub fn new() -> Self {
        Self {
            level: 1.0,
            flare: 0.0,
            kindling: 1.0,
        }
    }

    pub fn step(&mut self, logs_burning_in_pit: usize, dt: f32) {
        self.kindling = (self.kindling - dt / KINDLING_SECONDS).max(0.0);
        let fuel = COALS_LEVEL
            + (1.0 - COALS_LEVEL) * self.kindling
            + LEVEL_PER_LOG * logs_burning_in_pit as f32;
        self.level += (fuel.min(MAX_LEVEL) - self.level) * LEVEL_RESPONSE * dt;
        self.flare *= (-FLARE_DECAY * dt).exp();
    }

    pub fn log_landed(&mut self) {
        self.flare = (self.flare + LAND_FLARE).min(1.0);
    }

    pub fn log_ignited(&mut self) {
        self.flare = (self.flare + IGNITE_FLARE).min(1.0);
    }
}

#[derive(Default)]
pub struct Burn {
    /// 0 is cold, 1 is hot enough to catch.
    pub heat: f32,
    /// Fraction of the log used up.
    pub burned: f32,
    pub burning: bool,
    pub in_pit: bool,
}

impl Burn {
    /// `burn_seconds` is how long this log lasts from fresh to ash.
    pub fn step(&mut self, in_pit: bool, burn_seconds: f32, fire: &mut Fire, dt: f32) {
        // Only a cold log makes a splash, so waving one about can't pump the fire.
        if in_pit && !self.in_pit && self.heat == 0.0 {
            fire.log_landed();
        }
        self.in_pit = in_pit;

        let change = if in_pit {
            fire.level / IGNITE_SECONDS
        } else {
            -1.0 / COOL_SECONDS
        };
        self.heat = (self.heat + change * dt).clamp(0.0, 1.0);

        if self.heat == 0.0 {
            self.burning = false;
        } else if self.heat == 1.0 && !self.burning {
            self.burning = true;
            fire.log_ignited();
        }
        if self.burning {
            self.burned = (self.burned + dt / burn_seconds).min(1.0);
        }
    }

    pub fn is_ash(&self) -> bool {
        self.burned >= 1.0
    }

    /// Size relative to the fresh log: a slow shrink, then a quick crumble.
    pub fn scale(&self) -> f32 {
        const CRUMBLE: f32 = 0.88;
        const CRUMBLE_SCALE: f32 = 0.6;
        if self.burned < CRUMBLE {
            1.0 - (1.0 - CRUMBLE_SCALE) * self.burned / CRUMBLE
        } else {
            CRUMBLE_SCALE * (1.0 - self.burned) / (1.0 - CRUMBLE)
        }
    }
}

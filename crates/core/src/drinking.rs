//! Beers, and what they do to the player.

use crate::Game;

/// From full to empty, without coming up for air.
const DRINK_SECONDS: f32 = 6.0;
/// Drunkenness from one whole beer, for each percent of alcohol. Eight ordinary beers
/// are enough to be fully drunk.
const DRUNK_PER_PERCENT: f32 = 0.025;
/// Beer takes about three times this long to kick in, so the one too many is only
/// noticed too late.
const KICK_IN_SECONDS: f32 = 7.0;
/// Drunkenness per second.
const MIN_KICK_IN: f32 = 0.001;

struct Beer {
    percent: f32,
    is_open: bool,
    /// From 1, full, to 0.
    left: f32,
}

#[derive(Default)]
pub(crate) struct Drinking {
    beer: Option<Beer>,
    is_drinking: bool,
    finished: u32,
    drunkenness: f32,
    /// Drunkenness swallowed, but not felt yet.
    coming: f32,
}

impl Drinking {
    pub fn step(&mut self, seconds: f32) {
        // At least a trickle, or the last bit would take forever.
        let per_second = (self.coming / KICK_IN_SECONDS).max(MIN_KICK_IN);
        let felt = (per_second * seconds).min(self.coming);
        self.coming -= felt;
        self.drunkenness = (self.drunkenness + felt).min(1.0);
        self.drink(seconds);
    }

    fn drink(&mut self, seconds: f32) {
        let Some(beer) = &mut self.beer else { return };
        if !self.is_drinking || !beer.is_open {
            return;
        }
        let gulp = (seconds / DRINK_SECONDS).min(beer.left);
        beer.left -= gulp;
        self.coming += gulp * beer.percent * DRUNK_PER_PERCENT;
        if beer.left < 1e-4 {
            self.beer = None;
            self.is_drinking = false;
            self.finished += 1;
        }
    }
}

impl Game {
    /// Puts a closed beer in the player's hand, with this much alcohol in percent.
    /// Does nothing if they still have one.
    pub fn take_beer(&mut self, percent: f32) -> bool {
        if self.drinking.beer.is_some() {
            return false;
        }
        self.drinking.beer = Some(Beer {
            percent: percent.max(0.0),
            is_open: false,
            left: 1.0,
        });
        true
    }

    pub fn open_beer(&mut self) {
        if let Some(beer) = &mut self.drinking.beer {
            beer.is_open = true;
        }
    }

    /// Starts or stops drinking. Only an open beer goes down.
    pub fn set_drinking(&mut self, is_drinking: bool) {
        self.drinking.is_drinking = is_drinking;
    }

    /// How full the beer in the player's hand is, from 1 to 0, if they have one.
    pub fn beer_left(&self) -> Option<f32> {
        self.drinking.beer.as_ref().map(|beer| beer.left)
    }

    pub fn beer_is_open(&self) -> bool {
        self.drinking.beer.as_ref().is_some_and(|beer| beer.is_open)
    }

    /// Also the player's wizard level.
    pub fn beers_finished(&self) -> u32 {
        self.drinking.finished
    }

    /// How drunk the player is: 0 is sober, 1 is as drunk as it gets and doubles every
    /// log's points.
    pub fn drunkenness(&self) -> f32 {
        self.drinking.drunkenness
    }
}

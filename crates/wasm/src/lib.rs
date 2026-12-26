//! Browser bindings for `game-core`.

use game_core::{Game as Core, Rules};
use rapier3d::prelude::{Rotation, Vector};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Game {
    core: Core,
    /// `LOG_STRIDE` floats per log, read directly by JS: position, quaternion,
    /// scale, heat, burned, burning.
    log_state: Vec<f32>,
}

const LOG_STRIDE: usize = 11;

#[wasm_bindgen]
impl Game {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Self {
        let core = Core::new(seed);
        let mut game = Self {
            log_state: vec![0.0; core.log_count() * LOG_STRIDE],
            core,
        };
        game.write_log_state();
        game
    }

    /// Starts over with a new pile. The number of logs and the players stay the same.
    pub fn restart(&mut self, seed: u32) {
        self.core.restart(seed);
        self.write_log_state();
    }

    /// Times in seconds, where 0 means there's no limit. Penalties and rewards in points.
    #[allow(clippy::too_many_arguments)]
    pub fn set_rules(
        &mut self,
        grace: f32,
        place: f32,
        sit: f32,
        place_penalty: u32,
        sit_penalty: u32,
        collapse_penalty: u32,
        collapse_reward: u32,
    ) {
        self.core.set_rules(Rules {
            grace,
            place,
            sit,
            place_penalty,
            sit_penalty,
            collapse_penalty,
            collapse_reward,
        });
    }

    /// Whether somebody else is on a bench.
    pub fn set_sitting(&mut self, seat: usize, is_sitting: bool) {
        self.core.set_sitting(seat, is_sitting);
    }

    pub fn is_sitting(&self, seat: usize) -> bool {
        self.core.is_sitting(seat)
    }

    /// Whether the next turn waits for this player to sit down.
    pub fn has_to_sit(&self, seat: usize) -> bool {
        self.core.has_to_sit(seat)
    }

    /// Seconds until whoever the game waits for is punished. Nothing without a limit.
    pub fn time_left(&self) -> Option<f32> {
        self.core.time_left()
    }

    /// Whether this turn began without waiting any longer for this player to sit.
    pub fn has_stood_too_long(&self, seat: usize) -> bool {
        self.core.has_stood_too_long(seat)
    }

    /// Whether this turn began because this player took too long with theirs.
    pub fn was_too_slow(&self, seat: usize) -> bool {
        self.core.was_too_slow(seat)
    }

    /// Where people can sit: x and z for each place on the benches.
    pub fn spots(&self) -> Vec<f32> {
        self.core
            .spots()
            .iter()
            .flat_map(|at| [at.x, at.z])
            .collect()
    }

    pub fn sit_down(&mut self, spot: usize) {
        self.core.sit_down(spot);
    }

    /// Which of the places the player is on, if any.
    pub fn spot(&self) -> Option<usize> {
        self.core.spot()
    }

    pub fn stand_up(&mut self) {
        self.core.stand_up();
    }

    pub fn advance(&mut self, frame_seconds: f32) {
        self.core.advance(frame_seconds);
        self.write_log_state();
    }

    pub fn log_count(&self) -> usize {
        self.core.log_count()
    }

    pub fn log_stride(&self) -> usize {
        LOG_STRIDE
    }

    pub fn fire_level(&self) -> f32 {
        self.core.fire_level()
    }

    pub fn fire_flare(&self) -> f32 {
        self.core.fire_flare()
    }

    /// Address of the log state in wasm memory.
    pub fn log_state_ptr(&self) -> *const f32 {
        self.log_state.as_ptr()
    }

    /// Triangle list positions for one log.
    pub fn log_positions(&self, log: usize) -> Vec<f32> {
        let shape = self.core.log_shape(log);
        shape.triangles.iter().flat_map(|p| p.to_array()).collect()
    }

    /// Surface id for each triangle: 0 bark, 1 split face, 2 end grain.
    pub fn log_surfaces(&self, log: usize) -> Vec<u8> {
        let shape = self.core.log_shape(log);
        shape.surfaces.iter().map(|&s| s as u8).collect()
    }

    /// Eleven floats per prop: kind, position, quaternion, size.
    pub fn props(&self) -> Vec<f32> {
        let mut out = Vec::new();
        for prop in self.core.props() {
            out.push(prop.kind as u8 as f32);
            out.extend(prop.pose.translation.to_array());
            out.extend(prop.pose.rotation.to_array());
            out.extend(prop.size.to_array());
        }
        out
    }

    /// Index of the log under a ray, if any.
    pub fn pick(&self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32) -> Option<usize> {
        self.core
            .pick(Vector::new(ox, oy, oz), Vector::new(dx, dy, dz))
    }

    pub fn grab(&mut self, log: usize) {
        self.core.grab(log);
    }

    #[allow(clippy::too_many_arguments)]
    pub fn move_held(&mut self, x: f32, y: f32, z: f32, qx: f32, qy: f32, qz: f32, qw: f32) {
        self.core
            .move_held(Vector::new(x, y, z), Rotation::from_xyzw(qx, qy, qz, qw));
    }

    pub fn held_log(&self) -> Option<usize> {
        self.core.held_log()
    }

    /// Moves the player by a horizontal offset.
    pub fn walk(&mut self, x: f32, z: f32) {
        self.core.walk(x, z);
    }

    pub fn player_x(&self) -> f32 {
        self.core.player_position().x
    }

    pub fn player_z(&self) -> f32 {
        self.core.player_position().z
    }

    /// 0 grace period, 1 building, 2 collapsed, 3 waiting for everybody to sit.
    pub fn phase(&self) -> u8 {
        self.core.phase() as u8
    }

    /// 0 nothing, 1 the new log is on the coals, 2 still settling.
    pub fn hint(&self) -> u8 {
        self.core.hint() as u8
    }

    pub fn turn(&self) -> u32 {
        self.core.turn()
    }

    pub fn grace_left(&self) -> f32 {
        self.core.grace_left()
    }

    pub fn tower_size(&self) -> usize {
        self.core.tower_size()
    }

    pub fn score(&self) -> u32 {
        self.core.score()
    }

    /// How the latest log scored: points, points for height, speed and drink
    /// multipliers, then its position. Empty before the first one.
    pub fn last_award(&self) -> Vec<f32> {
        self.core.last_award().map_or_else(Vec::new, |award| {
            let mut out = vec![
                award.points as f32,
                award.height_points,
                award.speed,
                award.drink,
            ];
            out.extend(award.position.to_array());
            out
        })
    }

    /// Who placed the latest log.
    pub fn last_award_seat(&self) -> usize {
        self.core.last_award().map_or(0, |award| award.seat)
    }

    /// Who made the tower collapse, then how many points each seat gained or lost by it.
    /// Empty while it stands, or if there was no company.
    pub fn collapse(&self) -> Vec<i32> {
        self.core.collapse().map_or_else(Vec::new, |collapse| {
            let mut out = vec![collapse.culprit as i32];
            out.extend(collapse.changes);
            out
        })
    }

    /// What logs have hit since the last call. Six floats each: log, position, speed
    /// lost, and 1 for wood or 0 for anything else.
    pub fn take_hits(&mut self) -> Vec<f32> {
        let mut out = Vec::new();
        for hit in self.core.take_hits() {
            out.push(hit.log as f32);
            out.extend(hit.position.to_array());
            out.extend([hit.speed, f32::from(hit.on_wood)]);
        }
        out
    }

    /// Which seat has the player at this computer.
    pub fn take_seat(&mut self, seat: usize) {
        self.core.take_seat(seat);
    }

    pub fn my_seat(&self) -> usize {
        self.core.my_seat()
    }

    pub fn current_seat(&self) -> usize {
        self.core.current_seat()
    }

    pub fn is_my_turn(&self) -> bool {
        self.core.is_my_turn()
    }

    pub fn seat_count(&self) -> usize {
        self.core.seat_count()
    }

    pub fn is_here(&self, seat: usize) -> bool {
        self.core.is_here(seat)
    }

    pub fn points(&self, seat: usize) -> u32 {
        self.core.points(seat)
    }

    /// Someone sits down, or comes back. Returns false if there's no such seat.
    pub fn join(&mut self, seat: usize) -> bool {
        self.core.join(seat)
    }

    pub fn leave(&mut self, seat: usize) {
        self.core.leave(seat);
    }

    /// The log in the hands of whoever's turn it is.
    pub fn carried_log(&self) -> Option<usize> {
        self.core.carried_log()
    }

    /// Which pile this is. Log shapes have to be drawn anew when it changes.
    pub fn seed(&self) -> u32 {
        self.core.seed()
    }

    /// The campfire, for another computer to load.
    pub fn save(&self) -> Vec<u8> {
        self.core.save()
    }

    /// Returns false, and changes nothing, if it comes from another version of the game.
    pub fn load(&mut self, bytes: &[u8]) -> bool {
        let is_loaded = self.core.load(bytes);
        self.write_log_state();
        is_loaded
    }

    pub fn speed_bonus(&self) -> f32 {
        self.core.speed_bonus()
    }

    pub fn tower_height(&self) -> f32 {
        self.core.tower_height()
    }

    pub fn take_beer(&mut self, percent: f32) -> bool {
        self.core.take_beer(percent)
    }

    pub fn open_beer(&mut self) {
        self.core.open_beer();
    }

    pub fn set_drinking(&mut self, is_drinking: bool) {
        self.core.set_drinking(is_drinking);
    }

    /// From 1, full, to 0. Nothing without a beer in hand.
    pub fn beer_left(&self) -> Option<f32> {
        self.core.beer_left()
    }

    pub fn beer_is_open(&self) -> bool {
        self.core.beer_is_open()
    }

    pub fn beers_finished(&self) -> u32 {
        self.core.beers_finished()
    }

    /// From 0, sober, to 1.
    pub fn drunkenness(&self) -> f32 {
        self.core.drunkenness()
    }

    /// Metres the held log would fall before touching something.
    pub fn held_drop(&self) -> Option<f32> {
        self.core.held_drop()
    }

    pub fn release(&mut self) {
        self.core.release();
    }

    fn write_log_state(&mut self) {
        for (i, out) in self
            .log_state
            .as_chunks_mut::<LOG_STRIDE>()
            .0
            .iter_mut()
            .enumerate()
        {
            let pose = self.core.log_pose(i);
            out[..3].copy_from_slice(&pose.translation.to_array());
            out[3..7].copy_from_slice(&pose.rotation.to_array());
            out[7] = self.core.log_scale(i);
            out[8] = self.core.log_heat(i);
            out[9] = self.core.log_burned(i);
            out[10] = f32::from(self.core.log_is_burning(i));
        }
    }
}

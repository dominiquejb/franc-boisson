//! Playing the game by hand.

use game_core::{Game, Hint, Phase, Surface};
use rapier3d::prelude::{Rotation, Vector};
use std::f32::consts::FRAC_PI_2;

pub fn positions(game: &Game) -> Vec<Vector> {
    (0..game.log_count())
        .map(|i| game.log_pose(i).translation)
        .collect()
}

pub fn run(game: &mut Game, seconds: f32) {
    for _ in 0..(seconds * 60.0) as usize {
        game.advance(1.0 / 60.0);
    }
    for (i, at) in positions(game).into_iter().enumerate() {
        assert!(at.y > 0.0, "log {i} sank into the ground at {at}");
    }
}

/// Split logs have a flat side, which faces down when they aren't rotated.
pub fn split_logs(game: &Game) -> Vec<usize> {
    let mut logs: Vec<usize> = (0..game.log_count())
        .filter(|&i| game.log_shape(i).surfaces.contains(&Surface::Split))
        .collect();
    logs.sort_by(|&a, &b| {
        let height = |i| game.log_pose(i).translation.y;
        height(b).total_cmp(&height(a))
    });
    logs
}

pub fn carry(game: &mut Game, log: usize, to: Vector, rotation: Rotation) {
    game.grab(log);
    // Straight up first, or it can fling its neighbours off the pile and into the fire.
    let from = game.log_pose(log);
    let above = Vector::new(from.translation.x, 1.8, from.translation.z);
    game.move_held(above, from.rotation);
    run(game, 0.7);
    game.move_held(Vector::new(1.2, 1.8, 0.0), rotation);
    run(game, 1.0);
    game.move_held(Vector::new(to.x, 1.8, to.z), rotation);
    run(game, 1.0);
}

/// Lowers a log until it touches down, lets go, and waits for the outcome.
pub fn place(game: &mut Game, log: usize, x: f32, z: f32, rotation: Rotation) {
    // The turn can end before the log is let go, so don't wait for another.
    let turn = game.turn();
    carry(game, log, Vector::new(x, 0.0, z), rotation);
    let mut y = 1.8;
    while y > 0.1 && game.log_pose(log).translation.y - y < 0.03 {
        y -= 0.01;
        game.move_held(Vector::new(x, y, z), rotation);
        run(game, 0.05);
    }
    game.release();
    for _ in 0..60 {
        if game.turn() != turn || game.phase() == Phase::Collapsed || game.hint() == Hint::OnCoals {
            break;
        }
        run(game, 0.1);
    }
}

/// Crossed pairs, like a log cabin fire.
pub fn build(game: &mut Game, count: usize) {
    for (i, log) in split_logs(game).into_iter().take(count).enumerate() {
        let side = if i % 2 == 0 { -0.14 } else { 0.14 };
        let across = i / 2 % 2 == 1;
        let (x, z, turn) = if across {
            (0.0, side, FRAC_PI_2)
        } else {
            (side, 0.0, 0.0)
        };
        place(game, log, x, z, Rotation::from_rotation_y(turn));
        assert_eq!(
            (game.phase(), game.turn()),
            (Phase::Grace, i as u32 + 2),
            "log {i} ({log}) at {}, hint {:?}",
            game.log_pose(log).translation,
            game.hint(),
        );
    }
}

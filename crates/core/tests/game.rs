use game_core::{Game, Surface};
use rapier3d::prelude::Vector;

fn positions(game: &Game) -> Vec<Vector> {
    (0..game.log_count())
        .map(|i| game.log_pose(i).translation)
        .collect()
}

fn run(game: &mut Game, seconds: f32) {
    for _ in 0..(seconds * 60.0) as usize {
        game.advance(1.0 / 60.0);
    }
}

#[test]
fn pile_starts_settled_and_stacked() {
    for seed in 0..8 {
        let mut game = Game::new(seed);
        let before = positions(&game);
        run(&mut game, 3.0);
        for (i, (a, b)) in before.iter().zip(positions(&game)).enumerate() {
            assert!(
                a.distance(b) < 0.05,
                "seed {seed}: log {i} drifted {a} -> {b}"
            );
            assert!(b.y > 0.0 && b.y < 1.6, "seed {seed}: log {i} at {b}");
            let off = (b.x - 2.1).hypot(b.z + 0.9);
            assert!(off < 1.0, "seed {seed}: log {i} escaped the pile to {b}");
        }
        assert!(
            before.iter().any(|p| p.y > 0.5),
            "seed {seed}: pile is flat"
        );
    }
}

#[test]
fn log_meshes_are_closed_unique_and_wound_outwards() {
    let game = Game::new(1);
    let mut volumes = Vec::new();
    for i in 0..game.log_count() {
        let shape = game.log_shape(i);
        assert_eq!(shape.triangles.len(), shape.surfaces.len() * 3);
        assert!(shape.surfaces.contains(&Surface::Bark));
        // Area vectors of a closed surface cancel out.
        let mut area = Vector::ZERO;
        let mut volume = 0.0;
        for t in shape.triangles.chunks(3) {
            area += (t[1] - t[0]).cross(t[2] - t[0]);
            volume += t[0].dot(t[1].cross(t[2])) / 6.0;
        }
        assert!(area.length() < 1e-4, "log {i} has holes: {area}");
        assert!(volume > 0.001, "log {i} volume {volume}");
        volumes.push(volume);
    }
    volumes.sort_by(f32::total_cmp);
    assert!(volumes.windows(2).all(|w| w[0] != w[1]), "duplicate logs");
}

#[test]
fn a_log_can_be_picked_carried_and_dropped() {
    let mut game = Game::new(1);
    let top = positions(&game)
        .into_iter()
        .max_by(|a, b| a.y.total_cmp(&b.y))
        .unwrap();
    let log = game
        .pick(top + Vector::Y * 2.0, -Vector::Y)
        .expect("a log under the ray");
    game.grab(log);
    let lifted = Vector::new(1.0, 1.6, 0.5);
    game.move_held(lifted);
    run(&mut game, 1.5);
    let held = game.log_pose(log).translation;
    assert!(held.distance(lifted) < 0.1, "held log is at {held}");

    game.release();
    run(&mut game, 2.0);
    assert!(game.log_pose(log).translation.y < 0.3);
}

#[test]
fn picking_ignores_scenery_and_sky() {
    let game = Game::new(1);
    assert_eq!(game.pick(Vector::new(0.0, 3.0, 2.4), -Vector::Y), None);
    assert_eq!(game.pick(Vector::new(0.0, 3.0, 0.0), Vector::Y), None);
}

#[test]
fn same_seed_gives_the_same_pile() {
    assert_eq!(positions(&Game::new(7)), positions(&Game::new(7)));
}

/// Carries a log to a point and lets go of it.
fn drop_log(game: &mut Game, log: usize, over: Vector) {
    game.grab(log);
    game.move_held(Vector::new(1.2, 1.8, 0.0));
    run(game, 1.0);
    game.move_held(over);
    run(game, 0.7);
    game.release();
}

/// The logs on top of the pile, which can be lifted without a struggle.
fn top_logs(game: &Game, count: usize) -> Vec<usize> {
    let mut logs: Vec<usize> = (0..game.log_count()).collect();
    logs.sort_by(|&a, &b| {
        let height = |i| game.log_pose(i).translation.y;
        height(b).total_cmp(&height(a))
    });
    logs.truncate(count);
    logs
}

const ABOVE_FIRE: Vector = Vector::new(0.0, 1.2, 0.0);

#[test]
fn logs_dropped_on_the_fire_catch_and_burn_to_ash() {
    let mut game = Game::new(1);
    for (i, log) in top_logs(&game, 6).into_iter().enumerate() {
        let offset = Vector::new(0.1 * (i as f32 - 2.5), 0.0, 0.05 * i as f32);
        drop_log(&mut game, log, ABOVE_FIRE + offset);
        run(&mut game, 12.0);
        assert!(game.log_burned(log) > 0.0, "log {log} never caught");
        assert!(game.log_scale(log) < 1.0);
        run(&mut game, 75.0);
        assert_eq!(game.log_scale(log), 0.0, "log {log} is still there");
        game.grab(log);
        run(&mut game, 0.1);
    }
}

#[test]
fn feeding_the_fire_makes_it_bigger_and_neglect_makes_it_smaller() {
    let mut fed = Game::new(1);
    let mut neglected = Game::new(1);
    for log in top_logs(&fed, 3) {
        drop_log(&mut fed, log, ABOVE_FIRE);
        run(&mut fed, 1.0);
        assert!(fed.fire_flare() > 0.0, "no flare when log {log} landed");
    }
    run(&mut fed, 10.0);
    run(&mut neglected, 10.0);
    assert!(fed.fire_level() > neglected.fire_level() + 0.4);

    run(&mut neglected, 120.0);
    let low = neglected.fire_level();
    assert!((0.4..0.5).contains(&low), "coals settled at {low}");
}

#[test]
fn a_low_fire_can_be_revived() {
    let mut game = Game::new(1);
    run(&mut game, 120.0);
    let low = game.fire_level();
    let log = top_logs(&game, 1)[0];
    drop_log(&mut game, log, ABOVE_FIRE);
    run(&mut game, 15.0);
    assert!(game.fire_level() > low + 0.2);
}

#[test]
fn a_burning_log_goes_out_away_from_the_fire() {
    let mut game = Game::new(1);
    let log = top_logs(&game, 1)[0];
    drop_log(&mut game, log, ABOVE_FIRE);
    run(&mut game, 6.0);
    assert!(game.log_is_burning(log));
    drop_log(&mut game, log, Vector::new(0.0, 1.0, 1.6));
    run(&mut game, 9.0);
    assert!(!game.log_is_burning(log));
    let burned = game.log_burned(log);
    run(&mut game, 5.0);
    assert_eq!(game.log_burned(log), burned);
}

#[test]
fn the_pile_never_catches_by_itself() {
    let mut game = Game::new(1);
    run(&mut game, 30.0);
    assert!((0..game.log_count()).all(|i| game.log_heat(i) == 0.0));
}

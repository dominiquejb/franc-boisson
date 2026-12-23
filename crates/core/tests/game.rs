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

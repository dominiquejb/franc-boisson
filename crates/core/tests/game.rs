use game_core::{Game, Hint, Phase, Surface};
use rapier3d::prelude::{Rotation, Vector};
use std::f32::consts::FRAC_PI_2;

fn positions(game: &Game) -> Vec<Vector> {
    (0..game.log_count())
        .map(|i| game.log_pose(i).translation)
        .collect()
}

fn run(game: &mut Game, seconds: f32) {
    for _ in 0..(seconds * 60.0) as usize {
        game.advance(1.0 / 60.0);
    }
    for (i, at) in positions(game).into_iter().enumerate() {
        assert!(at.y > 0.0, "log {i} sank into the ground at {at}");
    }
}

#[test]
fn pile_starts_settled_and_stacked() {
    for seed in 0..60 {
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
            before.iter().any(|p| p.y > 0.45),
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
    game.move_held(lifted, Rotation::IDENTITY);
    run(&mut game, 1.5);
    let held = game.log_pose(log).translation;
    assert!(held.distance(lifted) < 0.1, "held log is at {held}");

    game.release();
    run(&mut game, 2.0);
    assert!(game.log_pose(log).translation.y < 0.3);
}

#[test]
fn the_landing_spot_is_where_the_log_ends_up() {
    let mut game = Game::new(1);
    assert_eq!(game.held_drop(), None);
    // Over the bare ground, then over a log already lying there.
    for already_there in 0..2 {
        let log = split_logs(&game)[0];
        carry(
            &mut game,
            log,
            Vector::new(1.5, 0.0, 1.5),
            Rotation::IDENTITY,
        );
        run(&mut game, 1.0);
        let drop = game.held_drop().expect("there's always the ground");
        let from = game.log_pose(log).translation.y;
        let mut lowest = from;
        game.release();
        for _ in 0..120 {
            run(&mut game, 0.017);
            lowest = lowest.min(game.log_pose(log).translation.y);
            // Rolling off afterwards is its own business.
            if from - lowest > drop - 0.02 {
                break;
            }
        }
        let fell = from - lowest;
        assert!(
            (fell - drop).abs() < 0.12,
            "log {already_there}: fell {fell}, not {drop}"
        );
    }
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

/// Split logs have a flat side, which faces down when they aren't rotated.
fn split_logs(game: &Game) -> Vec<usize> {
    let mut logs: Vec<usize> = (0..game.log_count())
        .filter(|&i| game.log_shape(i).surfaces.contains(&Surface::Split))
        .collect();
    logs.sort_by(|&a, &b| {
        let height = |i| game.log_pose(i).translation.y;
        height(b).total_cmp(&height(a))
    });
    logs
}

fn carry(game: &mut Game, log: usize, to: Vector, rotation: Rotation) {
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
fn place(game: &mut Game, log: usize, x: f32, z: f32, rotation: Rotation) {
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
fn build(game: &mut Game, count: usize) {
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

#[test]
fn careful_building_makes_a_tower() {
    for seed in 1..5 {
        let mut game = Game::new(seed);
        build(&mut game, 6);
        assert_eq!(game.tower_size(), 6);
    }
}

#[test]
fn the_grace_period_freezes_the_tower_then_ends() {
    let mut game = Game::new(1);
    build(&mut game, 2);
    let before = positions(&game);
    let burned = game.log_burned(split_logs(&game)[0]);
    run(&mut game, 4.5);
    assert_eq!(game.phase(), Phase::Grace);
    assert_eq!(positions(&game), before);
    assert_eq!(game.log_burned(split_logs(&game)[0]), burned);
    run(&mut game, 1.0);
    assert_eq!(game.phase(), Phase::Building);
}

#[test]
fn bringing_a_log_to_the_fire_ends_the_grace_period() {
    let mut game = Game::new(1);
    let log = split_logs(&game)[0];
    game.grab(log);
    game.move_held(Vector::new(1.3, 1.5, 0.0), Rotation::IDENTITY);
    run(&mut game, 1.0);
    assert_eq!(game.phase(), Phase::Grace);
    game.move_held(Vector::new(0.5, 1.5, 0.0), Rotation::IDENTITY);
    run(&mut game, 1.0);
    assert_eq!(game.phase(), Phase::Building);
}

#[test]
fn logs_on_the_coals_do_not_count_but_can_be_retrieved() {
    let mut game = Game::new(1);
    let log = split_logs(&game)[0];
    let sideways = Rotation::from_rotation_y(FRAC_PI_2);
    place(&mut game, log, 0.0, 0.4, sideways);
    assert_eq!((game.turn(), game.hint()), (1, Hint::OnCoals));
    place(&mut game, log, 0.0, 0.0, Rotation::IDENTITY);
    assert_eq!((game.turn(), game.hint()), (2, Hint::None));
}

#[test]
fn tower_logs_cannot_be_taken() {
    let mut game = Game::new(1);
    let log = split_logs(&game)[0];
    build(&mut game, 1);
    let above = game.log_pose(log).translation + Vector::Y;
    assert_eq!(game.pick(above, -Vector::Y), None);
    game.grab(log);
    assert_eq!(game.held_log(), None);
}

#[test]
fn ramming_the_tower_makes_it_collapse() {
    let mut game = Game::new(1);
    build(&mut game, 6);
    let ram = split_logs(&game)
        .into_iter()
        .find(|&i| game.log_pose(i).translation.x > 1.2)
        .unwrap();
    game.grab(ram);
    game.move_held(Vector::new(1.0, 1.4, 0.0), Rotation::IDENTITY);
    run(&mut game, 1.0);
    game.move_held(Vector::new(0.9, 0.35, 0.0), Rotation::IDENTITY);
    run(&mut game, 1.0);
    game.move_held(Vector::new(-1.2, 0.35, 0.0), Rotation::IDENTITY);
    run(&mut game, 2.0);
    assert_eq!(game.phase(), Phase::Collapsed);
}

#[test]
fn dawdling_lets_the_fire_bring_the_tower_down() {
    for seed in 1..5 {
        let mut game = Game::new(seed);
        build(&mut game, 6);
        run(&mut game, 5.0 + 15.0);
        assert_eq!(game.phase(), Phase::Building, "seed {seed}: fell too soon");
        let mut waited = 15;
        while game.phase() != Phase::Collapsed && waited < 180 {
            run(&mut game, 1.0);
            waited += 1;
        }
        println!("seed {seed}: fell after {waited}s");
        assert!(waited < 90, "seed {seed}: still up after {waited}s");
    }
}

#[test]
fn letting_a_small_tower_burn_away_loses_it() {
    let mut game = Game::new(1);
    build(&mut game, 1);
    run(&mut game, 5.0 + 120.0);
    assert_eq!(game.phase(), Phase::Collapsed);
}

#[test]
fn every_kind_of_log_settles_after_being_dropped() {
    for seed in 0..12 {
        for log in (seed as usize % 4..36).step_by(4) {
            let mut game = Game::new(seed);
            let roll = Rotation::from_rotation_z(log as f32 * 0.7);
            carry(&mut game, log, Vector::new(-0.1, 0.0, 0.0), roll);
            game.move_held(Vector::new(-0.1, 0.42, 0.0), roll);
            run(&mut game, 0.7);
            game.release();
            run(&mut game, 7.0);
            assert!(
                game.turn() == 2 || game.hint() == Hint::OnCoals,
                "seed {seed}, log {log} is still moving at {}",
                game.log_pose(log).translation
            );
        }
    }
}

#[test]
fn the_player_cannot_walk_through_things() {
    let mut game = Game::new(1);
    // Straight ahead is the fire, straight back is the bench.
    game.walk(0.0, -10.0);
    assert!(game.player_position().z > 1.0);
    game.walk(0.0, 1.0);
    let z = game.player_position().z;
    assert!(z < 2.0, "walked into the bench at {z}");
    // Around the fire and into the pile.
    game.walk(2.1, 0.0);
    game.walk(0.0, -10.0);
    let at = game.player_position();
    assert!(at.z > -0.5, "walked into the pile at {at}");
    game.walk(-100.0, 100.0);
    assert!(game.player_position().length() < 7.1);
}

#[test]
fn the_player_can_walk_up_to_the_cooler_but_not_through_it() {
    let mut game = Game::new(1);
    game.walk(3.3, 0.0);
    game.walk(0.0, -10.0);
    let at = game.player_position();
    assert!(at.z > -0.6 && at.z < 0.0, "stopped at {at}");
}

/// Walks in a straight line to a place given from the cabin, facing the fire.
fn walk_in_yard(game: &mut Game, x: f32, z: f32) -> f32 {
    let turn = Rotation::from_rotation_y(8.5_f32.atan2(11.0));
    let target = Vector::new(-8.5, 0.0, -11.0) + turn * Vector::new(x, 0.0, z);
    for _ in 0..2000 {
        let step = (target - game.player_position()).clamp_length_max(0.04);
        game.walk(step.x, step.z);
    }
    game.player_position().distance(target)
}

#[test]
fn the_player_can_walk_around_the_cabin_and_cars() {
    let mut game = Game::new(1);
    game.walk(-1.6, 0.0);
    // In front of the cabin, all the way around it, then between it and the 440i.
    let around_cabin = [
        (-3.5, 9.0),
        (-3.5, 4.0),
        (-3.5, -3.0),
        (3.2, -3.0),
        (3.2, 4.0),
    ];
    // Around the 440i, squeezing past the hatchback, then around all the cars.
    let around_cars = [
        (4.7, 4.0),
        (6.1, 3.0),
        (6.1, -3.5),
        (4.7, -5.5),
        (12.0, -5.0),
        (12.0, 4.0),
        (4.7, 6.0),
    ];
    for (x, z) in around_cabin.into_iter().chain(around_cars) {
        let missed = walk_in_yard(&mut game, x, z);
        assert!(missed < 0.05, "stuck {missed} m from {x}, {z}");
    }
}

#[test]
fn the_cabin_and_cars_are_solid() {
    for (x, z) in [(0.0, 0.0), (4.7, 0.3), (7.35, 0.0), (10.0, -0.4)] {
        let mut game = Game::new(1);
        game.walk(-1.6, 0.0);
        walk_in_yard(&mut game, x, 6.0);
        let missed = walk_in_yard(&mut game, x, z);
        assert!(missed > 1.9, "walked into {x}, {z}");
    }
}

#[test]
fn higher_logs_score_more() {
    let mut game = Game::new(1);
    assert_eq!((game.score(), game.last_award()), (0, None));
    build(&mut game, 1);
    let first = game.last_award().unwrap();
    assert_eq!(game.score(), first.points);
    let mut game = Game::new(1);
    build(&mut game, 5);
    let fifth = game.last_award().unwrap();
    assert!(
        fifth.height_points > first.height_points * 1.5,
        "{first:?} {fifth:?}"
    );
    assert!(game.score() > first.points + fifth.points);
    assert!(game.tower_height() > fifth.position.y);
}

#[test]
fn faster_logs_score_more() {
    let award = |waited: f32| {
        let mut game = Game::new(1);
        run(&mut game, waited);
        build(&mut game, 1);
        game.last_award().unwrap()
    };
    let (fast, slow, slowest) = (award(0.0), award(10.0), award(60.0));
    assert!(fast.points > slow.points && slow.points > slowest.points);
    assert!(fast.speed < 3.0);
    assert_eq!(slowest.speed, 1.0);
}

fn drink_up(game: &mut Game, percent: f32) {
    assert!(game.take_beer(percent));
    game.open_beer();
    game.set_drinking(true);
    run(game, 6.5);
}

#[test]
fn a_beer_has_to_be_opened_and_drunk() {
    let mut game = Game::new(1);
    assert_eq!(game.beer_left(), None);
    game.set_drinking(true);
    assert!(game.take_beer(5.0));
    assert!(!game.take_beer(5.0), "one at a time");
    run(&mut game, 1.0);
    assert_eq!(game.beer_left(), Some(1.0), "it's still closed");

    game.open_beer();
    run(&mut game, 3.0);
    let half = game.beer_left().unwrap();
    assert!((half - 0.5).abs() < 0.02, "{half}");
    game.set_drinking(false);
    run(&mut game, 1.0);
    assert_eq!(game.beer_left(), Some(half), "it keeps");
    assert_eq!(game.beers_finished(), 0);

    game.set_drinking(true);
    run(&mut game, 3.5);
    assert_eq!((game.beer_left(), game.beers_finished()), (None, 1));
    assert!(game.drunkenness() < 0.07, "it hasn't kicked in yet");
    run(&mut game, 60.0);
    assert!((game.drunkenness() - 0.125).abs() < 0.001);
}

#[test]
fn stronger_beers_hit_harder_up_to_a_limit() {
    let mut game = Game::new(1);
    drink_up(&mut game, 12.0);
    run(&mut game, 60.0);
    assert!((game.drunkenness() - 0.3).abs() < 0.001);
    for _ in 0..4 {
        drink_up(&mut game, 12.0);
    }
    run(&mut game, 60.0);
    assert_eq!((game.drunkenness(), game.beers_finished()), (1.0, 5));
}

#[test]
fn drinking_multiplies_points() {
    let award = |percent: f32| {
        let mut game = Game::new(1);
        // The same time passes either way.
        drink_up(&mut game, percent);
        run(&mut game, 60.0);
        build(&mut game, 1);
        game.last_award().unwrap()
    };
    let (sober, drunk) = (award(0.0), award(100.0));
    assert_eq!((sober.drink, drunk.drink), (1.0, 2.0));
    assert!(drunk.points.abs_diff(sober.points * 2) <= 1);
}

#[test]
fn waiting_for_a_log_to_settle_costs_nothing() {
    let mut game = Game::new(1);
    let log = split_logs(&game)[0];
    carry(
        &mut game,
        log,
        Vector::new(0.0, 0.0, 0.0),
        Rotation::IDENTITY,
    );
    game.move_held(Vector::new(0.0, 0.4, 0.0), Rotation::IDENTITY);
    run(&mut game, 1.0);
    game.release();
    let bonus = game.speed_bonus();
    run(&mut game, 0.5);
    assert_eq!((game.turn(), game.hint()), (1, Hint::Settling));
    assert!(bonus - game.speed_bonus() < 0.05);
}

#[test]
fn dropped_logs_are_heard_once_and_louder_from_higher() {
    let loudest = |height: f32| {
        let mut game = Game::new(1);
        run(&mut game, 1.0);
        assert_eq!(game.take_hits(), [], "a settled pile is silent");
        let log = split_logs(&game)[0];
        game.grab(log);
        // Up first, clear of the pile, then over open ground.
        for at in [Vector::new(2.1, 1.9, -0.9), Vector::new(1.6, height, 1.6)] {
            game.move_held(at, Rotation::IDENTITY);
            run(&mut game, 1.5);
        }
        game.take_hits();
        game.release();
        run(&mut game, 2.0);
        let hits = game.take_hits();
        assert!((1..8).contains(&hits.len()), "{hits:?}");
        assert!(hits.iter().all(|hit| hit.log == log && !hit.on_wood));
        hits.iter().map(|hit| hit.speed).fold(0.0, f32::max)
    };
    let (low, high) = (loudest(0.6), loudest(1.8));
    assert!(high > low * 1.3, "{low} {high}");
}

#[test]
fn building_knocks_on_wood() {
    let mut game = Game::new(1);
    build(&mut game, 2);
    let hits = game.take_hits();
    assert!(hits.iter().any(|hit| hit.on_wood), "{hits:?}");
}

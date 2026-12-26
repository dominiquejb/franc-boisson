//! Several players, each with a game of their own.

mod common;

use common::{build, carry, place, positions, run, split_logs};
use game_core::{Game, MAX_PLAYERS, Phase};
use rapier3d::prelude::{Rotation, Vector};
use std::f32::consts::FRAC_PI_2;

/// Everyone's computer, with the same campfire on each.
fn gather(seed: u32, count: usize) -> Vec<Game> {
    let mut host = Game::new(seed);
    for seat in 1..count {
        assert!(host.join(seat));
    }
    let save = host.save();
    let mut games = vec![host];
    for seat in 1..count {
        // They were looking at another pile until now.
        let mut game = Game::new(1000);
        assert!(game.load(&save));
        game.take_seat(seat);
        games.push(game);
    }
    games
}

fn share(games: &mut [Game], from: usize) {
    let save = games[from].save();
    for (seat, game) in games.iter_mut().enumerate() {
        if seat != from {
            assert!(game.load(&save));
        }
    }
}

/// Everyone places one log after another, passing the tower on each time.
fn build_together(games: &mut [Game], count: usize) {
    for i in 0..count {
        let seat = i % games.len();
        for game in games.iter() {
            assert_eq!((game.current_seat(), game.turn()), (seat, i as u32 + 1));
        }
        let log = split_logs(&games[seat])
            .into_iter()
            .find(|&log| games[seat].log_pose(log).translation.x > 1.2)
            .unwrap();
        let side = if i % 2 == 0 { -0.14 } else { 0.14 };
        let (x, z, turn) = if i / 2 % 2 == 1 {
            (0.0, side, FRAC_PI_2)
        } else {
            (side, 0.0, 0.0)
        };
        place(&mut games[seat], log, x, z, Rotation::from_rotation_y(turn));
        assert_eq!(games[seat].phase(), Phase::Grace, "log {i}");
        share(games, seat);
    }
}

fn stands_for(game: &mut Game) -> u32 {
    for second in 0..120 {
        if game.phase() == Phase::Collapsed {
            return second;
        }
        run(game, 1.0);
    }
    120
}

#[test]
fn a_tower_can_be_built_by_passing_it_around() {
    for seed in 1..5 {
        let mut games = gather(seed, 3);
        build_together(&mut games, 7);
        let points: Vec<u32> = (0..3).map(|seat| games[0].points(seat)).collect();
        assert!(points.iter().all(|&points| points > 0));
        for (seat, game) in games.iter().enumerate() {
            assert_eq!(game.tower_size(), 7);
            assert_eq!(game.score(), points[seat]);
            assert_eq!(game.last_award().unwrap().seat, 0);
            assert_eq!(game.save(), games[0].save(), "seed {seed}, seat {seat}");
        }
    }
}

#[test]
fn a_tower_stands_as_long_after_it_is_passed_on() {
    for seed in 1..5 {
        let mut alone = Game::new(seed);
        build(&mut alone, 6);
        let mut other = Game::new(1000);
        assert!(other.load(&alone.save()));
        assert_eq!(positions(&other), positions(&alone));
        let (kept, passed) = (stands_for(&mut alone), stands_for(&mut other));
        println!("seed {seed}: fell after {kept} s, or {passed} s when passed on");
        assert!(
            passed > 20,
            "seed {seed}: fell after {passed} s, not {kept}"
        );
    }
}

#[test]
fn a_pile_stays_put_after_it_is_passed_on() {
    for seed in 0..20 {
        let mut game = Game::new(1000);
        assert!(game.load(&Game::new(seed).save()));
        let before = positions(&game);
        run(&mut game, 3.0);
        for (i, (a, b)) in before.iter().zip(positions(&game)).enumerate() {
            assert!(a.distance(b) < 1e-5, "seed {seed}: log {i}: {a} -> {b}");
        }
    }
}

#[test]
fn a_passed_on_pile_comes_loose_when_a_log_is_taken() {
    let mut game = Game::new(1000);
    assert!(game.load(&Game::new(1).save()));
    // From the bottom, so that the ones above have to follow.
    let before = positions(&game);
    let low = (0..before.len())
        .filter(|&log| before[log].y < 0.2)
        .collect::<Vec<_>>();
    for log in low {
        game.grab(log);
        game.move_held(before[log] + Vector::new(0.0, 0.2, 1.2), Rotation::IDENTITY);
        run(&mut game, 1.0);
        game.release();
    }
    run(&mut game, 1.0);
    let after = positions(&game);
    let fell = (0..before.len())
        .filter(|&log| before[log].y - after[log].y > 0.1)
        .count();
    assert!(fell > 5, "only {fell} logs came down");
}

#[test]
fn a_game_can_be_passed_on_in_the_middle_of_anything() {
    let mut game = Game::new(1);
    build(&mut game, 3);
    run(&mut game, 60.0);
    // Logs have shrunk, and one is in the air.
    let log = *split_logs(&game)
        .iter()
        .find(|&&log| game.log_burned(log) == 0.0)
        .unwrap();
    carry(
        &mut game,
        log,
        Vector::new(1.5, 0.0, 1.5),
        Rotation::IDENTITY,
    );
    game.release();
    run(&mut game, 0.2);
    let mut other = Game::new(1000);
    assert!(other.load(&game.save()));
    assert_eq!(other.save(), game.save());
    run(&mut game, 2.0);
    run(&mut other, 2.0);
    for (i, (a, b)) in positions(&game).iter().zip(positions(&other)).enumerate() {
        assert!(a.distance(b) < 0.1, "log {i}: {a} or {b}");
        assert!((game.log_burned(i) - other.log_burned(i)).abs() < 0.001);
    }
}

#[test]
fn ash_stays_ash_and_an_older_state_can_come_back() {
    let mut game = Game::new(1);
    build(&mut game, 1);
    let before = game.save();
    let log = split_logs(&game)
        .into_iter()
        .find(|&log| game.log_heat(log) > 0.0)
        .unwrap();
    run(&mut game, 300.0);
    assert_eq!(game.log_scale(log), 0.0);
    let mut other = Game::new(1);
    assert!(other.load(&game.save()));
    assert_eq!((other.log_scale(log), other.tower_size()), (0.0, 0));
    assert!(game.load(&before));
    assert_eq!(game.save(), before);
}

#[test]
fn only_the_current_player_can_touch_logs() {
    let mut games = gather(1, 2);
    let log = split_logs(&games[0])[0];
    let above = games[0].log_pose(log).translation + Vector::Y;
    assert_eq!(games[1].pick(above, -Vector::Y), None);
    games[1].grab(log);
    assert_eq!(games[1].held_log(), None);
    assert!(games[0].pick(above, -Vector::Y).is_some());
    games[0].grab(log);

    // The other sees it being carried, without holding it.
    share(&mut games, 0);
    assert_eq!(
        (games[1].held_log(), games[1].carried_log()),
        (None, Some(log))
    );
    games[1].release();
    assert_eq!(games[1].carried_log(), Some(log));
}

#[test]
fn watchers_glide_along_but_still_digest() {
    let mut games = gather(1, 2);
    let log = split_logs(&games[0])[0];
    assert!(games[1].take_beer(5.0));
    games[1].open_beer();
    games[1].set_drinking(true);
    let start = positions(&games[1]);
    run(&mut games[1], 7.0);
    assert_eq!((positions(&games[1]), games[1].turn()), (start.clone(), 1));
    assert_eq!(games[1].phase(), Phase::Grace, "time is up to the other");
    assert!(games[1].drunkenness() > 0.0);
    assert_eq!(games[0].drunkenness(), 0.0);

    carry(
        &mut games[0],
        log,
        Vector::new(1.5, 0.0, 1.5),
        Rotation::IDENTITY,
    );
    share(&mut games, 0);
    let (from, to) = (start[log], games[0].log_pose(log).translation);
    assert!(games[1].log_pose(log).translation.distance(from) < 0.01);
    games[1].advance(0.05);
    let half = games[1].log_pose(log).translation;
    assert!(half.distance(from.lerp(to, 0.5)) < 0.05, "{half}");
    games[1].advance(0.05);
    assert!(games[1].log_pose(log).translation.distance(to) < 0.01);
}

#[test]
fn whoever_leaves_is_skipped_and_keeps_their_points() {
    let mut games = gather(1, 3);
    build_together(&mut games, 3);
    let points = games[0].points(1);
    run(&mut games[0], 10.0);
    share(&mut games, 0);
    for game in &mut games {
        assert!(game.last_award().is_some() && game.speed_bonus() < 2.5);
        game.leave(1);
        assert_eq!(game.current_seat(), 0);
        // In the middle of their turn.
        game.leave(0);
        assert_eq!((game.current_seat(), game.phase()), (2, Phase::Grace));
        // They scored nothing, and whoever is next doesn't pay for their dawdling.
        assert_eq!((game.last_award(), game.speed_bonus()), (None, 3.0));
    }
    assert!(games[2].is_my_turn());
    for game in &mut games {
        assert!(game.join(1));
        assert_eq!((game.current_seat(), game.points(1)), (2, points));
        game.leave(2);
        assert_eq!(game.current_seat(), 1);
    }
}

#[test]
fn the_fire_waits_for_somebody_when_everyone_has_left() {
    let mut game = Game::new(1);
    game.leave(0);
    assert!(game.join(3));
    assert_eq!((game.current_seat(), game.seat_count()), (3, 4));
    assert!(!game.is_here(1));
    assert!(!game.join(MAX_PLAYERS));
}

#[test]
fn a_new_game_keeps_the_players_and_sobers_them_up() {
    let mut games = gather(1, 2);
    build_together(&mut games, 2);
    for game in &mut games {
        assert!(game.take_beer(5.0));
    }
    games[1].walk(1.0, 0.0);
    let place = games[1].player_position();
    games[0].restart(2);
    assert_eq!((games[0].current_seat(), games[0].points(0)), (1, 0));
    share(&mut games, 0);
    assert!(games[1].is_my_turn());
    assert_eq!((games[1].seed(), games[1].beer_left()), (2, None));
    assert_eq!(games[1].player_position(), place, "nobody gets moved");
    assert_eq!(positions(&games[1]), positions(&games[0]));
}

#[test]
fn nonsense_is_refused_and_changes_nothing() {
    let mut game = Game::new(1);
    build(&mut game, 1);
    let good = game.save();
    println!("{} bytes", good.len());
    assert!(good.len() < 4000);
    let mut bad = vec![Vec::new(), vec![0; good.len()], vec![0xff; good.len()]];
    for length in (0..good.len()).step_by(7) {
        bad.push(good[..length].to_vec());
    }
    bad.push([&good[..], &[0]].concat());
    // Another version of the game.
    bad.push([&[good[0] + 1], &good[1..]].concat());
    for bytes in bad {
        assert!(!game.load(&bytes), "took {} bytes", bytes.len());
        assert_eq!(game.save(), good);
    }
    // Damaged ones may be taken, but never crash.
    for at in (0..good.len()).step_by(3) {
        let mut bytes = good.clone();
        bytes[at] ^= 0x41;
        game.load(&bytes);
        game.advance(0.05);
        assert!(game.load(&good));
    }
}

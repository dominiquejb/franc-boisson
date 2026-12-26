//! Time limits and sitting down, with several players at one computer.

#[allow(dead_code)]
mod common;

use common::{carry, place, run, split_logs};
use game_core::{Game, Phase, Rules};
use rapier3d::prelude::{Rotation, Vector};

const RULES: Rules = Rules {
    grace: 5.0,
    place: 30.0,
    sit: 10.0,
    place_penalty: 40,
    sit_penalty: 25,
    collapse_penalty: 1000,
    collapse_reward: 500,
};

/// The first turn has begun before the others came.
fn start(players: usize) -> Game {
    let mut game = Game::new(1);
    game.set_rules(RULES);
    for seat in 1..players {
        assert!(game.join(seat));
    }
    game
}

fn place_one(game: &mut Game, x: f32) {
    let log = split_logs(game)
        .into_iter()
        .find(|&log| game.log_pose(log).translation.x > 1.2)
        .unwrap();
    place(game, log, x, 0.0, Rotation::IDENTITY);
}

#[test]
fn the_next_turn_waits_until_everyone_else_sits() {
    let mut game = start(3);
    place_one(&mut game, 0.14);
    assert_eq!((game.phase(), game.current_seat()), (Phase::Waiting, 1));
    let waits_for = |game: &Game| [0, 1, 2].map(|seat| game.has_to_sit(seat));
    assert_eq!(waits_for(&game), [true, false, true]);
    game.take_seat(1);
    run(&mut game, 4.0);
    // Nothing burns or costs points meanwhile, and no log can be taken.
    assert_eq!(game.speed_bonus(), 3.0);
    let log = split_logs(&game)[0];
    let above = game.log_pose(log).translation + Vector::Y;
    assert_eq!(game.pick(above, -Vector::Y), None);
    game.grab(log);
    assert_eq!(game.held_log(), None);

    game.set_sitting(0, true);
    run(&mut game, 1.0);
    assert_eq!(waits_for(&game), [false, false, true]);
    game.set_sitting(2, true);
    run(&mut game, 0.1);
    assert_eq!(game.phase(), Phase::Grace);
    assert!(game.time_left().unwrap() > 29.0);
    assert!((0..3).all(|seat| !game.has_stood_too_long(seat)));
    assert!(game.pick(above, -Vector::Y).is_some());
}

#[test]
fn whoever_keeps_standing_loses_points() {
    let mut game = start(3);
    place_one(&mut game, 0.14);
    let points = game.points(0);
    game.take_seat(1);
    game.set_sitting(2, true);
    run(&mut game, 9.5);
    assert_eq!((game.phase(), game.points(0)), (Phase::Waiting, points));
    run(&mut game, 1.0);
    assert_eq!((game.phase(), game.points(0)), (Phase::Grace, points - 25));
    assert_eq!(
        [0, 1, 2].map(|seat| game.has_stood_too_long(seat)),
        [true, false, false]
    );
}

#[test]
fn a_turn_that_takes_too_long_is_passed_on() {
    let mut game = start(2);
    // The log hangs over the fire, but is never let go.
    let log = split_logs(&game)[0];
    carry(&mut game, log, Vector::ZERO, Rotation::IDENTITY);
    run(&mut game, 40.0);
    assert_eq!((game.phase(), game.current_seat()), (Phase::Waiting, 1));
    assert!(game.was_too_slow(0) && !game.was_too_slow(1));
    assert_eq!(
        (game.points(0), game.last_award()),
        (0, None),
        "never negative"
    );
    assert_eq!((game.tower_size(), game.carried_log()), (0, None));

    // It lies beside the fire, for anyone to take.
    game.take_seat(1);
    run(&mut game, 2.0);
    let at = game.log_pose(log).translation;
    assert!(at.y < 0.2 && at.x.hypot(at.z) > 0.8, "{at}");
}

#[test]
fn nobody_is_rushed_alone_or_while_the_tower_settles() {
    let mut game = Game::new(1);
    game.set_rules(RULES);
    assert_eq!(game.time_left(), None);
    run(&mut game, 60.0);
    assert_eq!((game.turn(), game.phase()), (1, Phase::Building));
    place_one(&mut game, 0.14);
    assert_eq!((game.turn(), game.phase()), (2, Phase::Grace));

    // Company arrives halfway, and the player gets all the time there is.
    run(&mut game, 20.0);
    game.join(1);
    assert_eq!(game.time_left(), Some(30.0));
}

#[test]
fn the_turn_begins_when_those_who_stood_have_left() {
    let mut game = start(2);
    place_one(&mut game, 0.14);
    game.take_seat(1);
    game.leave(0);
    run(&mut game, 0.1);
    assert_eq!((game.phase(), game.time_left()), (Phase::Grace, None));
}

#[test]
fn a_new_fire_waits_too_and_nobody_gets_moved() {
    let mut game = start(2);
    game.sit_down(3);
    let place = game.player_position();
    game.restart(2);
    assert_eq!((game.phase(), game.turn()), (Phase::Waiting, 1));
    assert_eq!((game.spot(), game.player_position()), (Some(3), place));
}

#[test]
fn waiting_is_passed_on() {
    let mut game = start(2);
    place_one(&mut game, 0.14);
    let mut other = Game::new(1000);
    other.set_rules(RULES);
    assert!(other.load(&game.save()));
    other.take_seat(1);
    assert_eq!(other.save(), game.save());
    assert_eq!(other.time_left(), game.time_left());
    run(&mut other, 11.0);
    assert!(other.has_stood_too_long(0));
    assert!(game.load(&other.save()));
    assert!(game.has_stood_too_long(0));
}

#[test]
fn benches_can_be_sat_on_and_left_again() {
    let mut game = Game::new(1);
    let spots = game.spots().to_vec();
    assert_eq!(spots.len(), 8);
    for (i, &spot) in spots.iter().enumerate() {
        game.sit_down(i);
        assert!(game.is_sitting(0));
        assert_eq!((game.spot(), game.player_position()), (Some(i), spot));
        game.walk(1.0, 0.0);
        assert_eq!(game.player_position(), spot);
        let log = split_logs(&game)[0];
        game.grab(log);
        assert_eq!(game.held_log(), None);
        game.stand_up();
        let up = game.player_position();
        assert!(up.distance(spot) < 0.6);
        // Nothing is in the way there.
        game.walk(1e-6, 0.0);
        assert!(game.player_position().distance(up) < 1e-3, "spot {i}");
    }
    game.sit_down(99);
    assert_eq!(game.spot(), None);
}

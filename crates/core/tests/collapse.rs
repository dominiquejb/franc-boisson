//! What a collapse costs, and who profits.

#[allow(dead_code)]
mod common;

use common::{carry, place, run, split_logs};
use game_core::{Game, Phase, Rules};
use rapier3d::prelude::{Rotation, Vector};

const RULES: Rules = Rules {
    grace: 5.0,
    place: 0.0,
    sit: 0.0,
    place_penalty: 0,
    sit_penalty: 0,
    collapse_penalty: 1000,
    collapse_reward: 500,
};

/// `players` around a tower of one log, placed by the first. It's `culprit`'s turn.
fn start(players: usize, culprit: usize) -> Game {
    let mut game = Game::new(1);
    game.set_rules(RULES);
    let log = split_logs(&game)[0];
    place(&mut game, log, 0.14, 0.0, Rotation::IDENTITY);
    assert_eq!(game.turn(), 2);
    for seat in 1..players {
        assert!(game.join(seat));
    }
    // The turn goes around to them, as those before them step out for a moment.
    for seat in 0..culprit {
        game.leave(seat);
    }
    for seat in 0..culprit {
        game.join(seat);
    }
    game.take_seat(culprit);
    assert_eq!(game.current_seat(), culprit);
    game
}

fn points(game: &Game) -> Vec<u32> {
    (0..game.seat_count())
        .map(|seat| game.points(seat))
        .collect()
}

/// Everybody waits until the only log is ash.
fn burn_down(game: &mut Game) {
    for _ in 0..600 {
        if game.phase() == Phase::Collapsed {
            return;
        }
        run(game, 1.0);
    }
    panic!("it still stands");
}

/// Sweeps another log through the tower.
fn knock_over(game: &mut Game) {
    let log = split_logs(game)
        .into_iter()
        .find(|&log| game.log_pose(log).translation.x > 1.2)
        .unwrap();
    carry(
        game,
        log,
        Vector::new(1.1, 0.0, 0.0),
        Rotation::from_rotation_y(std::f32::consts::FRAC_PI_2),
    );
    // Back and forth, lower each time, as a log that only slides over hasn't fallen.
    for y in [0.3, 0.25, 0.2, 0.15] {
        for x in [1.1, -1.5] {
            game.move_held(Vector::new(x, y, 0.0), Rotation::IDENTITY);
            run(game, 1.5);
            if game.phase() == Phase::Collapsed {
                return;
            }
        }
    }
    panic!("it still stands");
}

/// Gains for each seat, going by the points before and after.
fn gains(before: &[u32], after: &[u32]) -> Vec<i32> {
    (before.iter().zip(after))
        .map(|(&before, &after)| after as i32 - before as i32)
        .collect()
}

#[test]
fn alone_a_collapse_costs_nothing() {
    let mut game = start(1, 0);
    let before = points(&game);
    burn_down(&mut game);
    assert_eq!(points(&game), before);
    assert_eq!(game.collapse(), None);
}

#[test]
fn with_two_the_other_one_gains() {
    let mut game = start(2, 1);
    let before = points(&game);
    burn_down(&mut game);
    assert_eq!(gains(&before, &points(&game)), [500, 0]);
    assert_eq!(game.collapse().unwrap().culprit, 1);
}

#[test]
fn rewards_halve_going_back_and_the_last_gets_nothing() {
    for (players, culprit, expected) in [
        (3, 1, vec![500, 0, 0]),
        (3, 2, vec![0, 500, 0]),
        (4, 2, vec![250, 500, 0, 0]),
        // Back past the first seat, to the end of the table.
        (5, 1, vec![500, 0, 0, 125, 250]),
        (6, 5, vec![0, 62, 125, 250, 500, 0]),
    ] {
        let mut game = start(players, culprit);
        let before = points(&game);
        burn_down(&mut game);
        let gained = gains(&before, &points(&game));
        assert_eq!(gained, expected, "{players} players, {culprit} dropped it");
        let collapse = game.collapse().unwrap();
        assert_eq!(collapse.culprit, culprit);
        assert_eq!(collapse.changes[..players], expected);
    }
}

#[test]
fn whoever_left_is_skipped() {
    let mut game = start(5, 3);
    game.leave(2);
    let before = points(&game);
    burn_down(&mut game);
    assert_eq!(gains(&before, &points(&game)), [250, 500, 0, 0, 0]);

    // With one other left, they are first and last.
    let mut game = start(3, 1);
    game.leave(0);
    let before = points(&game);
    burn_down(&mut game);
    assert_eq!(gains(&before, &points(&game)), [0, 0, 500]);
}

#[test]
fn the_culprit_pays_but_never_more_than_they_have() {
    let mut game = start(3, 0);
    let before = points(&game);
    assert!(before[0] > 0 && before[0] < 1000);
    knock_over(&mut game);
    assert_eq!(points(&game), [0, 0, 500]);
    assert_eq!(
        game.collapse().unwrap().changes[..3],
        [-(before[0] as i32), 0, 500]
    );

    let mut game = start(3, 0);
    game.set_rules(Rules {
        collapse_penalty: 7,
        ..RULES
    });
    knock_over(&mut game);
    assert_eq!(points(&game), [before[0] - 7, 0, 500]);
}

#[test]
fn it_is_settled_once_and_passed_on() {
    let mut game = start(3, 1);
    let mut watcher = Game::new(1000);
    watcher.set_rules(RULES);
    assert!(watcher.load(&game.save()));
    watcher.take_seat(2);
    burn_down(&mut game);
    let after = points(&game);
    let collapse = game.collapse();

    // A watcher works nothing out by themself.
    run(&mut watcher, 5.0);
    assert_eq!((watcher.phase(), watcher.collapse()), (Phase::Grace, None));
    assert!(watcher.load(&game.save()));
    assert_eq!(watcher.save(), game.save());
    for game in [&mut game, &mut watcher] {
        run(game, 5.0);
        assert_eq!((points(game), game.collapse()), (after.clone(), collapse));
        // The culprit storms off, and someone else looks after the ruins.
        game.leave(1);
        assert_eq!(game.current_seat(), 2);
        run(game, 5.0);
        assert_eq!((points(game), game.collapse()), (after.clone(), collapse));
        game.join(1);
        run(game, 5.0);
        assert_eq!(points(game), after);
    }

    game.restart(2);
    assert_eq!((points(&game), game.collapse()), (vec![0; 3], None));
    assert!(watcher.load(&game.save()));
    assert_eq!(watcher.collapse(), None);
}

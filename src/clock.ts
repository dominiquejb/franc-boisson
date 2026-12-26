import { find, setText } from './dom';
import { type Hud, Hint, listNames, Phase } from './hud';
import { pickLateShout } from './shouts';
import type { Sounds } from './sound/sounds';
import { PENALTIES, TIMERS } from './timers';
import type { Game } from './wasm/game';

/** Shows how long whoever the game waits for has left, and makes a scene when that isn't long. */
export class Clock {
  private readonly clock = find('#clock');
  private readonly final = find('#final');
  private readonly number = find('#final b');
  private readonly order = find('#final span');
  private readonly isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** The last second shown in everybody's face. */
  private called = 0;
  private wasWaiting = false;
  /** Who was late for which turn, so that each scolding is only heard once. */
  private scolded = '';

  constructor(
    private readonly game: Game,
    private readonly hud: Hud,
    private readonly sounds: Sounds,
    private readonly nameOf: (seat: number) => string,
  ) {}

  /** Nobody gets scolded for what happened before the player came in. */
  catchUp() {
    this.scolded = this.late().key;
  }

  update() {
    const { game } = this;
    const isWaiting = game.phase() === Phase.Waiting;
    const left = game.time_left();
    const seconds = Math.ceil(left ?? 0);
    // Their log is on the tower, so they've made it.
    const isSafe = game.hint() === Hint.Settling;
    const isShown = left !== undefined && !isSafe;
    this.clock.hidden = !isShown;
    if (isShown) setText(this.clock, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
    this.clock.classList.toggle('late', seconds <= TIMERS.inYourFace * 2);

    const isMine = isWaiting ? game.has_to_sit(game.my_seat()) : game.is_my_turn();
    const isFinal = isShown && seconds > 0 && seconds <= TIMERS.inYourFace;
    this.final.hidden = !isFinal;
    this.final.classList.toggle('mine', isMine);
    if (isFinal && seconds !== this.called) this.call(seconds, isWaiting, isMine);
    this.called = isFinal ? seconds : 0;

    const { key, slow, stood } = this.late();
    if (key !== this.scolded) this.scold(slow, stood);
    else if (this.wasWaiting && game.phase() === Phase.Grace && game.is_my_turn()) {
      this.hud.announce('Envoye!', this.orders);
    }
    this.scolded = key;
    this.wasWaiting = isWaiting;
  }

  private get orders() {
    return TIMERS.placeLog > 0 ? `Everybody sits. You have ${TIMERS.placeLog} seconds.` : 'Everybody sits. Get a log.';
  }

  private call(seconds: number, isWaiting: boolean, isMine: boolean) {
    setText(this.number, String(seconds));
    setText(this.order, isMine ? (isWaiting ? 'Sit down!' : 'Place it!') : '');
    this.sounds.countDown(seconds, isMine);
    if (this.isStill) return;
    const [from, tilt] = isMine ? [2.2, seconds % 2 ? 7 : -7] : [1.4, 0];
    this.final.animate(
      [
        { scale: from, rotate: `${tilt * 2}deg`, opacity: 0 },
        { scale: 1, rotate: `${tilt}deg`, opacity: 1, offset: 0.18 },
        // Thinner at the end, to see what you're doing through it.
        { scale: 0.92, rotate: `${tilt}deg`, opacity: 0.35 },
      ],
      { duration: 1000, easing: 'ease-out', fill: 'forwards' },
    );
  }

  private late() {
    const { game } = this;
    const seats = Array.from({ length: game.seat_count() }, (_, seat) => seat);
    const slow = seats.filter((seat) => game.was_too_slow(seat));
    const stood = seats.filter((seat) => game.has_stood_too_long(seat));
    // Without the turn when all is well, so that a new one is no news.
    const key = slow.length + stood.length > 0 ? [game.seed(), game.turn(), slow, '/', stood].join() : '';
    return { key, slow, stood };
  }

  private scold(slow: number[], stood: number[]) {
    if (slow.length + stood.length === 0) return;
    const [who, what, points] =
      stood.length > 0
        ? [stood, 'too long to sit down', PENALTIES.sitDown]
        : [slow, 'too long to place a log', PENALTIES.placeLog];
    const cost = points > 0 ? `: −${points} points` : '';
    const mine = this.game.is_my_turn() && this.game.phase() === Phase.Grace ? '. Your turn, go!' : '';
    this.hud.announce(pickLateShout(), `${this.list(who)} took ${what}${cost}${mine}`);
    this.sounds.scold();
  }

  /** The player comes first, as it's about them. */
  private list(seats: number[]) {
    const me = this.game.my_seat();
    return listNames([...(seats.includes(me) ? ['You'] : []), ...seats.filter((seat) => seat !== me).map(this.nameOf)]);
  }
}

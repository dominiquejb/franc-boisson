import * as THREE from 'three/webgpu';
import type { Game } from './wasm/game';
import type { CanBurst } from './scene/can-burst';
import type { Sounds } from './sound/sounds';
import { find, setText } from './dom';
import { Phase } from './hud';
import { pickShout } from './shouts';

const BEST_KEY = 'best-score';
/** The points hang in the air this long before flying to the scoreboard. */
const HANG_MS = 1300;
const FLIGHT_MS = 450;

export const formatPoints = (points: number) => Math.round(points).toLocaleString('en');

/** The scoreboard in the corner, and the fuss made about every log that scores. */
export class Scoring {
  private best = Number(localStorage.getItem(BEST_KEY)) || 0;
  private readonly root = find('#hud');
  private readonly name = find('#player');
  private readonly score = find('#score');
  private readonly bestLine = find('#best');
  private readonly isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly at = new THREE.Vector3();
  private turn = 1;
  /** The score that has reached the scoreboard, and what it shows while counting up to them. */
  private landed = 0;
  private shown = 0;
  /** The most points this round, even if some were lost since. */
  private peak = 0;
  /** The most the scoreboard has shown, which follows once points land. */
  private shownPeak = 0;
  /** Counts restarts, so that points still in the air from an earlier round don't land. */
  private round = 0;

  constructor(
    private readonly game: Game,
    private readonly cans: CanBurst,
    private readonly sounds: Sounds,
    /** Who has a seat, unless it's the player themself. */
    private readonly friendAt: (seat: number) => string | undefined,
  ) {}

  /** Takes over the points of a game that was already going on, without a fuss. */
  catchUp() {
    this.reset();
    this.turn = this.game.turn();
    this.landed = this.shown = this.game.score();
  }

  /** Best score of the rounds before this one. */
  get earlierBest() {
    return this.best;
  }

  /** Whether this round has beaten an earlier one. */
  get isNewBest() {
    return this.best > 0 && this.peak > this.best;
  }

  get highest() {
    return this.peak;
  }

  update(delta: number, camera: THREE.Camera, playerName: string) {
    const turn = this.game.turn();
    if (turn < this.turn) this.reset();
    else if (turn > this.turn) this.celebrate(camera);
    this.turn = turn;
    const score = this.game.score();
    // Saved right away, in case the page is closed before the tower falls.
    if (score > this.peak && score > this.best) localStorage.setItem(BEST_KEY, String(score));
    this.peak = Math.max(this.peak, score);
    // Punished for being late, or everybody settling up after a collapse, which can also pay.
    this.landed = this.game.phase() === Phase.Collapsed ? score : Math.min(this.landed, score);

    this.shown = THREE.MathUtils.damp(this.shown, this.landed, 9, delta);
    if (this.landed - this.shown < 1) this.shown = this.landed;
    setText(this.name, playerName);
    setText(this.score, formatPoints(this.shown));
    this.shownPeak = Math.max(this.shownPeak, this.shown);
    setText(this.bestLine, `Best ${formatPoints(Math.max(this.best, this.shownPeak))}`);
  }

  private reset() {
    this.round++;
    this.landed = this.shown = this.peak = this.shownPeak = 0;
    this.best = Number(localStorage.getItem(BEST_KEY)) || 0;
    for (const pop of this.root.querySelectorAll('.pop')) pop.remove();
  }

  private celebrate(camera: THREE.Camera) {
    const award = this.game.last_award();
    // Someone left in the middle of their turn.
    if (award.length === 0) return;
    const [points, height, speed, drink, x, y, z] = award;
    const friend = this.friendAt(this.game.last_award_seat());
    const total = this.game.score();
    this.at.set(x, y, z);
    if (!this.isStill) this.cans.burst(this.at, 25 + points / 7);
    this.sounds.score(points, this.at);

    const pop = document.createElement('div');
    pop.className = 'pop';
    const add = (className: string, text: string) => {
      const line = document.createElement('p');
      line.className = className;
      line.textContent = text;
      pop.append(line);
    };
    add('shout', friend ? `${friend}: ${pickShout(points)}` : pickShout(points));
    add('points', `+${formatPoints(points)}`);
    const drunk = drink > 1 ? ` · Drunk ×${drink.toFixed(1)}` : '';
    add('sums', `Height ${formatPoints(height)} · Speed ×${speed.toFixed(1)}${drunk}`);
    // Bigger scores get bigger letters.
    pop.style.setProperty('--size', String(THREE.MathUtils.clamp(0.75 + points / 900, 0.8, 1.7)));

    const [left, top] = this.onScreen(camera, x, y + 0.25, z);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    this.root.append(pop);
    void this.fly(pop, total, friend === undefined);
  }

  /** Where a place in the world is on screen, kept clear of the edges. */
  private onScreen(camera: THREE.Camera, x: number, y: number, z: number) {
    const { innerWidth, innerHeight } = window;
    this.at.set(x, y, z).project(camera);
    // Behind the player, everything comes out mirrored.
    if (this.at.z > 1) this.at.set(0, 0, 0);
    const within = (value: number) => THREE.MathUtils.clamp(value, -0.55, 0.55);
    return [
      ((within(this.at.x) + 1) / 2) * innerWidth,
      ((1 - within(this.at.y)) / 2) * innerHeight,
    ];
  }

  /** To the scoreboard, if they're the player's own. */
  private async fly(pop: HTMLElement, total: number, isMine: boolean) {
    const { round } = this;
    const from = pop.getBoundingClientRect();
    const to = this.score.getBoundingClientRect();
    const x = to.x + to.width / 2 - (from.x + from.width / 2);
    const y = to.y + to.height / 2 - (from.y + from.height / 2);
    const end = this.isStill || !isMine ? { opacity: 0 } : { transform: `translate(${x}px, ${y}px) scale(0.15)`, opacity: 0.4 };
    const flight = pop.animate([{}, end], {
      delay: HANG_MS,
      duration: FLIGHT_MS,
      easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)',
      fill: 'forwards',
    });
    // Cancelled if a new round removes it.
    await flight.finished.catch(() => undefined);
    pop.remove();
    if (round !== this.round || !isMine) return;
    this.landed = total;
    this.sounds.bank();
    if (this.isStill) return;
    this.score.animate([{ transform: 'scale(1.6)', color: '#fff' }, {}], { duration: 450, easing: 'ease-out' });
  }
}

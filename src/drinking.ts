import { BEERS } from './beers';
import type { Controls } from './controls';
import { find, setText } from './dom';
import { SWEET_SPOT_END } from './drunkenness';
import type { CanInHand } from './scene/can-in-hand';
import type { Staff } from './scene/staff';
import type { Sounds } from './sound/sounds';
import type { Game } from './wasm/game';

/** From the crack of the can to the first gulp. */
const OPENING_SECONDS = 0.8;
const GULP_SECONDS = 0.62;
const LEVEL_MS = 2600;

/** How drunk that is, in words. */
const STAGES: [from: number, word: string][] = [
  [0.95, 'Complètement fini'],
  [0.75, 'Paqueté'],
  [SWEET_SPOT_END, 'Chaud'],
  [0.2, 'En pleine forme'],
  [0.01, 'Réchauffé'],
  [0, 'Sober'],
];

/** Taking, opening and drinking beers, with the meters that go with them. */
export class Drinking {
  private readonly hud = find('#hud');
  private readonly panel = find('#beer');
  private readonly name = find('#beer .name');
  private readonly left = find('#beer .left');
  private readonly hint = find('#beer .hint');
  private readonly stage = find('#stage');
  private readonly level = find('#level');
  private readonly drunk = find('#drunk');
  private readonly worth = find('#worth');
  private sinceOpened = 0;
  private untilGulp = 0;
  private finished = 0;
  private kind = 0;
  /** Right now, for the others to see. */
  isDrinking = false;

  constructor(
    private readonly game: Game,
    private readonly can: CanInHand,
    private readonly staff: Staff,
    private readonly sounds: Sounds,
  ) {}

  /** The kind of the latest beer, by its place in the list. */
  get beer() {
    return this.kind;
  }

  take(kind: number) {
    const { name, percent, color } = BEERS[kind];
    if (!this.game.take_beer(percent)) return;
    this.can.take(kind);
    this.kind = kind;
    this.sounds.takeCan();
    this.name.textContent = `${name} · ${percent}%`;
    this.panel.style.setProperty('--label', `#${color.toString(16).padStart(6, '0')}`);
  }

  /** Call before advancing the simulation. */
  update(delta: number, controls: Controls) {
    const { game } = this;
    const wants = controls.wantsToDrink && game.beer_left() !== undefined;
    if (wants && !game.beer_is_open()) {
      game.open_beer();
      this.sounds.openCan();
      this.sinceOpened = 0;
      this.untilGulp = 0;
    }
    if (controls.active) this.sinceOpened += delta;
    const isDrinking = wants && this.sinceOpened > OPENING_SECONDS;
    game.set_drinking(isDrinking);
    this.isDrinking = isDrinking && game.beer_left() !== undefined;
    if (isDrinking) {
      this.untilGulp -= delta;
      if (this.untilGulp <= 0) {
        this.untilGulp = GULP_SECONDS;
        this.sounds.gulp();
      }
    }

    const finished = game.beers_finished();
    if (finished > this.finished) this.celebrate(finished);
    else if (finished < this.finished) this.staff.reset();
    this.finished = finished;
    const left = game.beer_left();
    this.can.update(delta, left, game.beer_is_open(), isDrinking);
    this.staff.update(delta, game.held_log() !== undefined);
    this.show(left);
  }

  private celebrate(level: number) {
    const { kind } = this;
    this.sounds.finishBeer();
    this.can.handOver(() => {
      // Unless a new game began meanwhile.
      if (this.game.beers_finished() === 0) return;
      this.staff.extend(kind);
      this.sounds.tapeCan();
    });
    const pop = document.createElement('div');
    pop.className = 'pop level-up';
    for (const [className, text] of [
      ['shout', `Wizard level ${level}!`],
      ['sums', 'Wait for it…'],
    ]) {
      const line = document.createElement('p');
      line.className = className;
      line.textContent = text;
      pop.append(line);
    }
    this.hud.append(pop);
    setTimeout(() => pop.remove(), LEVEL_MS);
  }

  private show(left: number | undefined) {
    const { game } = this;
    const drunkenness = game.drunkenness();
    this.drunk.style.scale = `${drunkenness} 1`;
    this.drunk.classList.toggle('bad', drunkenness >= SWEET_SPOT_END);
    setText(this.stage, STAGES.find(([from]) => drunkenness >= from)![1]);
    setText(this.level, `Wizard level ${game.beers_finished()}`);
    setText(this.worth, `Logs worth ×${(1 + drunkenness).toFixed(1)}`);
    this.panel.hidden = left === undefined;
    if (left === undefined) return;
    this.panel.style.setProperty('--left', String(left));
    setText(this.left, `${Math.ceil(left * 100)}% left`);
    const hint = game.beer_is_open() ? 'Hold right mouse to drink' : 'Right-click to open it';
    setText(this.hint, game.held_log() === undefined ? hint : 'Put the log down first');
  }
}

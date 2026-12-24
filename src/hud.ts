import type { Game } from './wasm/game';

/** Match `Phase` and `Hint` in crates/core/src/turns.rs. */
export const Phase = { Grace: 0, Building: 1, Collapsed: 2 } as const;
const Hint = { None: 0, OnCoals: 1, Settling: 2 } as const;

const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;

export class Hud {
  private readonly root = find('#hud');
  private readonly turn = find('#turn');
  private readonly grace = find('#grace');
  private readonly message = find('#message');

  constructor(private readonly game: Game) {}

  /** `nearby` is what the player can do with the thing they are looking at. */
  update(active: boolean, playerName: string, nearby?: string) {
    const { game } = this;
    const phase = game.phase();
    const logs = game.tower_size();
    setText(this.turn, `${playerName} · Turn ${game.turn()} · ${logs} ${logs === 1 ? 'log' : 'logs'} in the tower`);
    this.grace.style.scale = `${game.grace_left()} 1`;
    this.root.classList.toggle('active', active);
    setText(this.message, active ? (nearby ?? this.prompt(phase)) : PAUSED);
  }

  private prompt(phase: number) {
    if (phase === Phase.Collapsed) {
      return `The tower fell on turn ${this.game.turn()}. Press R to rebuild.`;
    }
    if (this.game.held_log() !== undefined) {
      return 'Click to let go · Hold right mouse to turn the log · Scroll to move it closer or further';
    }
    if (this.game.hint() === Hint.OnCoals) {
      return 'That log is on the coals. It has to rest on the tower. Pick it up and try again.';
    }
    if (this.game.hint() === Hint.Settling) return 'Steady… waiting for the tower to settle.';
    return phase === Phase.Grace
      ? 'The tower is holding still. Choose a log from the pile.'
      : 'The tower is burning! Add a log before it shifts.';
  }
}

const PAUSED = 'Paused. Click to keep playing · WASD to walk · Shift to run · Space to jump · Mouse to look · Esc to pause';

function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

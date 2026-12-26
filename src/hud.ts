import type { Game } from './wasm/game';
import { find, setText } from './dom';
import { formatPoints, type Scoring } from './scoring';
import { pickFailShout } from './shouts';

/** Match `Phase` and `Hint` in crates/core/src/turns.rs. */
export const Phase = { Grace: 0, Building: 1, Collapsed: 2 } as const;
const Hint = { None: 0, OnCoals: 1, Settling: 2 } as const;

const ANNOUNCEMENT_MS = 2600;

export class Hud {
  private readonly root = find('#hud');
  private readonly turn = find('#turn');
  private readonly grace = find('#grace');
  private readonly speed = find('#speed');
  private readonly message = find('#message');
  private readonly over = find('#over');

  constructor(
    private readonly game: Game,
    private readonly scoring: Scoring,
  ) {}

  /**
   * `nearby` is what the player can do with the thing they are looking at. `other` is who has
   * the turn, if it's a friend. `isShared` when friends are around at all.
   */
  update(active: boolean, nearby?: string, other?: string, isShared = false) {
    const { game } = this;
    const phase = game.phase();
    const logs = game.tower_size();
    const height = logs > 0 ? `, ${formatHeight(game.tower_height())} high` : '';
    const whose = other ? `${other}’s turn` : isShared ? 'Your turn' : `Turn ${game.turn()}`;
    setText(this.turn, `${whose} · ${logs} ${logs === 1 ? 'log' : 'logs'} in the tower${height}`);
    setText(this.speed, phase === Phase.Collapsed ? '' : `Speed bonus ×${game.speed_bonus().toFixed(1)}`);
    this.grace.style.scale = `${game.grace_left()} 1`;
    this.root.classList.toggle('active', active);
    const isOver = phase === Phase.Collapsed;
    if (isOver && this.over.hidden) this.showResult(other, isShared);
    this.over.hidden = !isOver;
    this.root.classList.toggle('over', isOver);
    // The big one says it all.
    setText(this.message, isOver ? '' : active ? (nearby ?? (other ? watching(phase, other) : this.prompt(phase))) : '');
  }

  /** Big letters in the middle for a moment. */
  announce(title: string, line: string) {
    const pop = document.createElement('div');
    pop.className = 'pop level-up';
    for (const [className, text] of [
      ['shout', title],
      ['sums', line],
    ]) {
      pop.append(Object.assign(document.createElement('p'), { className, textContent: text }));
    }
    this.root.append(pop);
    setTimeout(() => pop.remove(), ANNOUNCEMENT_MS);
  }

  private showResult(other: string | undefined, isShared: boolean) {
    const { game, scoring } = this;
    const { earlierBest } = scoring;
    const best = scoring.isNewBest ? ' · New best!' : earlierBest > 0 ? ` · Best ${formatPoints(earlierBest)}` : '';
    setText(find('#over .shout'), pickFailShout());
    setText(
      find('#over .result'),
      `${other ? `${other} dropped the tower!` : isShared ? 'You dropped the tower!' : 'The tower fell!'} ${isShared ? 'You have ' : ''}${formatPoints(game.score())} points, ${formatHeight(game.tower_height())} high${best}`,
    );
  }

  private prompt(phase: number) {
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

function watching(phase: number, name: string) {
  return phase === Phase.Grace ? `${name} is choosing a log. Have a beer.` : `${name} is building. Say something distracting.`;
}

const formatHeight = (metres: number) => `${Math.round(metres * 100)} cm`;

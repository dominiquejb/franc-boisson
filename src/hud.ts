import type { Game } from './wasm/game';
import { find, setText } from './dom';
import { formatPoints, type Scoring } from './scoring';
import { pickFailShout } from './shouts';
import { Verdict } from './verdict';

/** Match `Phase` and `Hint` in crates/core/src/turns.rs. */
export const Phase = { Grace: 0, Building: 1, Collapsed: 2, Waiting: 3 } as const;
export const Hint = { None: 0, OnCoals: 1, Settling: 2 } as const;

const ANNOUNCEMENT_MS = 2600;

export class Hud {
  private readonly root = find('#hud');
  private readonly turn = find('#turn');
  private readonly grace = find('#grace');
  private readonly speed = find('#speed');
  private readonly message = find('#message');
  private readonly over = find('#over');
  private readonly verdict: Verdict;
  private latest?: HTMLElement;

  constructor(
    private readonly game: Game,
    private readonly scoring: Scoring,
    nameOf: (seat: number) => string,
  ) {
    this.verdict = new Verdict(game, nameOf);
  }

  /**
   * `nearby` is what the player can do with the thing they are looking at. `other` is who has
   * the turn, if it's a friend. `isShared` when friends are around at all. `standing` are the
   * others who have to sit down before it begins.
   */
  update(active: boolean, nearby?: string, other?: string, isShared = false, standing: string[] = []) {
    const { game } = this;
    const phase = game.phase();
    const logs = game.tower_size();
    const height = logs > 0 ? `, ${formatHeight(game.tower_height())} high` : '';
    const isWaiting = phase === Phase.Waiting;
    const whose = isWaiting ? (other ? `${other} is next` : 'You’re next') : other ? `${other}’s turn` : isShared ? 'Your turn' : `Turn ${game.turn()}`;
    setText(this.turn, `${whose} · ${logs} ${logs === 1 ? 'log' : 'logs'} in the tower${height}`);
    setText(this.speed, isWaiting || phase === Phase.Collapsed ? '' : `Speed bonus ×${game.speed_bonus().toFixed(1)}`);
    this.grace.style.scale = `${game.grace_left()} 1`;
    this.root.classList.toggle('active', active);
    const isOver = phase === Phase.Collapsed;
    if (isOver && this.over.hidden) this.showResult(other, isShared);
    this.over.hidden = !isOver;
    this.root.classList.toggle('over', isOver);
    // The big one says it all.
    const what = isWaiting ? this.waiting(standing, other) : other ? watching(phase, other) : this.prompt(phase);
    const isSitting = game.spot() !== undefined;
    const mustGetUp = isSitting && !other && !isWaiting && isShared;
    const sentence = nearby ?? (mustGetUp ? 'It’s your turn! E to get up.' : isSitting ? `${what} · E to get up` : what);
    setText(this.message, isOver || !active ? '' : sentence);
    this.message.classList.toggle('urgent', active && (mustGetUp || game.has_to_sit(game.my_seat())));
  }

  private waiting(standing: string[], other?: string) {
    if (this.game.has_to_sit(this.game.my_seat())) return 'Sit down! Everybody is waiting for you. Find a bench and press E.';
    if (standing.length === 0) return 'Here we go…';
    const line = `Waiting for ${listNames(standing)} to sit down.`;
    return other ? `${line} Then it’s ${other}’s turn.` : `${line} Then it’s your turn.`;
  }

  /** Big letters in the middle for a moment, unless there's more recent news. */
  announce(title: string, line: string) {
    const pop = document.createElement('div');
    pop.className = 'pop level-up';
    for (const [className, text] of [
      ['shout', title],
      ['sums', line],
    ]) {
      pop.append(Object.assign(document.createElement('p'), { className, textContent: text }));
    }
    this.latest?.remove();
    this.latest = pop;
    this.root.append(pop);
    setTimeout(() => pop.remove(), ANNOUNCEMENT_MS);
  }

  private showResult(other: string | undefined, isShared: boolean) {
    const { game, scoring } = this;
    const { earlierBest } = scoring;
    const height = formatHeight(game.tower_height());
    setText(find('#over .shout'), pickFailShout());
    const verdict = this.verdict.show(height);
    // On a line of its own, as the points above it are what's left after paying.
    const record = scoring.isNewBest ? `Your new best: ${formatPoints(scoring.highest)}!` : earlierBest > 0 ? `Your best is still ${formatPoints(earlierBest)}` : '';
    setText(find('#over .record'), verdict ? record : '');
    const best = scoring.isNewBest ? ' · New best!' : earlierBest > 0 ? ` · Best ${formatPoints(earlierBest)}` : '';
    setText(
      find('#over .result'),
      verdict ?? `${other ? `${other} dropped the tower!` : isShared ? 'You dropped the tower!' : 'The tower fell!'} ${isShared ? 'You have ' : ''}${formatPoints(game.score())} points, ${height} high${best}`,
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

export const listNames = (names: string[]) => new Intl.ListFormat('en').format(names);

const formatHeight = (metres: number) => `${Math.round(metres * 100)} cm`;

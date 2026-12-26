import { find, setText } from './dom';
import { listNames } from './hud';
import { formatPoints } from './scoring';
import type { Game } from './wasm/game';

interface Row {
  seat: number;
  name: string;
  points: number;
  change: number;
}

/** Who pays for a collapse, who profits, and who wins the fire. Only with company. */
export class Verdict {
  private readonly table = find('#over tbody');
  private readonly winner = find('#over .winner');

  constructor(
    private readonly game: Game,
    private readonly nameOf: (seat: number) => string,
  ) {}

  /** Returns who did it, as a sentence, or nothing if nobody had to pay. */
  show(height: string) {
    const { game } = this;
    const [culprit, ...changes] = game.collapse();
    const isShared = culprit !== undefined;
    find('#over').classList.toggle('shared', isShared);
    this.table.replaceChildren();
    setText(this.winner, '');
    if (!isShared) return;

    const rows = changes
      .map((change, seat) => ({ seat, name: this.name(seat), points: game.points(seat), change }))
      .filter(({ seat }) => game.is_here(seat))
      .sort((a, b) => b.points - a.points);
    const most = rows[0]?.points ?? 0;
    const winners = most > 0 ? rows.filter(({ points }) => points === most) : [];
    for (const row of rows) this.add(row, culprit, winners.includes(row), Math.max(...changes));
    setText(this.winner, this.praise(winners, culprit));

    const loss = -changes[culprit];
    const cost = loss > 0 ? `That’s ${formatPoints(loss)} points up in smoke.` : 'It cost them nothing, as they had nothing.';
    const mine = 'It cost you nothing, as you had nothing.';
    const isMe = culprit === game.my_seat();
    return `${isMe ? 'You' : this.nameOf(culprit)} dropped the tower, all ${height} of it! ${isMe && loss === 0 ? mine : cost}`;
  }

  private name(seat: number) {
    return seat === this.game.my_seat() ? 'You' : this.nameOf(seat);
  }

  private add({ seat, name, points, change }: Row, culprit: number, isWinner: boolean, biggest: number) {
    const row = document.createElement('tr');
    const isCulprit = seat === culprit;
    row.classList.toggle('culprit', isCulprit);
    row.classList.toggle('unchanged', change === 0);
    row.classList.toggle('winning', isWinner);
    const sign = change > 0 ? '+' : change < 0 ? '−' : '';
    for (const [className, text] of [
      ['who', name],
      ['change', `${sign}${formatPoints(Math.abs(change))}`],
      ['why', isCulprit ? 'for the demolition' : reason(change, biggest)],
      ['total', formatPoints(points)],
    ]) {
      row.append(Object.assign(document.createElement('td'), { className, textContent: text }));
    }
    this.table.append(row);
  }

  private praise(winners: Row[], culprit: number) {
    if (winners.length === 0) return 'Nobody has a single point. The fire wins.';
    if (winners.length > 1) return `${listNames(winners.map(({ name }) => name))} win the fire together. Kiss!`;
    const [{ seat, name }] = winners;
    const isMe = seat === this.game.my_seat();
    const wins = `${name} ${isMe ? 'win' : 'wins'} the fire`;
    return seat === culprit ? `${wins} anyway. Y’a pas d’justice.` : `${wins}! Somebody get ${isMe ? 'you' : 'them'} a beer.`;
  }
}

/** Why someone else got what they got. */
function reason(change: number, biggest: number) {
  if (change === 0) return 'for watching';
  return change === biggest ? 'for leaving it like that' : 'for looking innocent';
}

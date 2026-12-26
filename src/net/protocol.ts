/*
 * What the game and the room server say to each other. Both use this file.
 *
 * Talk about who's there is JSON. Everything that's sent many times a second is binary,
 * after four bytes: kind, seat, round, and whether it's worth keeping.
 */

export const MAX_PLAYERS = 6;
export const MAX_NAME = 16;
export const MAX_LOOK = 300;
export const MAX_TEXT = 120;
export const HEADER = 4;
export const MAX_BINARY = 8192;

/** `Pose` is where someone stands. `Fire` is the whole campfire, from `Game.save`. */
export const Kind = { Pose: 1, Fire: 2 } as const;

export interface Person {
  seat: number;
  name: string;
  /** The look they made themselves, as text. Without it, they look like their name. */
  look?: string;
}

export type ToServer =
  /** `key` is a secret of this browser tab, to get the same seat back. */
  | { type: 'hello'; version: string; key: string; name: string; look?: string }
  | { type: 'say'; text: string }
  | { type: 'restart'; round: number };

export type ToPlayer =
  /** `hasFire` if there's a campfire to wait for. Otherwise, the first one in brings theirs. */
  | { type: 'welcome'; seat: number; round: number; people: Person[]; hasFire: boolean }
  | { type: 'joined'; person: Person }
  | { type: 'left'; seat: number }
  /** Passed on to whoever is there, and kept nowhere. */
  | { type: 'said'; seat: number; text: string }
  /** Everyone starts over with this pile, at the same point in the conversation. */
  | { type: 'restart'; round: number; seed: number }
  | { type: 'refused'; reason: 'version' | 'full' };

/** Closing codes after which there's no point in coming back. */
export const Closed = { Replaced: 4000, Asleep: 4001, Refused: 4002 } as const;

export const isRoomCode = (code: string) => /^[a-z]{2,12}-[a-z]{2,12}-\d{4}$/.test(code);

/*
 * How long everybody gets, in seconds. Change a number, save, and the game follows.
 * With `placeLog: 0` there's all the time in the world, and with `sitDown: 0` nobody has to sit.
 *
 * Sitting down and placing a log only have a limit with friends around. Alone, there's nobody
 * to keep waiting.
 */
export const TIMERS = {
  /** After somebody's turn, for everyone but the next player to find a bench. */
  sitDown: 15,
  /** To choose a log and put it on the tower. The time it takes to settle doesn't count. */
  placeLog: 60,
  /** The start of that, during which the tower doesn't burn or move. */
  frozenTower: 5,
  /** The end of any timer, when it's IN YOUR FACE. */
  inYourFace: 5,
};

/** What being late costs, in points. Nobody goes below zero. */
export const PENALTIES = {
  /** Still standing when time is up. The turn begins anyway. */
  sitDown: 50,
  /** No log on the tower in time. The turn goes to the next player. */
  placeLog: 100,
};

/**
 * What it costs to drop the tower with friends around, in points. Burning it down by doing nothing
 * counts too. Alone, it's free.
 */
export const COLLAPSE = {
  /** For whoever did it. They can't go below zero either. */
  penalty: 1000,
  /**
   * For the player just before them, who left it like that. The one before gets half, the one before
   * that half again, and the last one nothing. With only two players, the other one gets it all.
   */
  reward: 500,
};

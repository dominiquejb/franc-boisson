/*
 * The tuned cars out on the backroads. Change a number, save, and the game follows.
 * Every `[least, most]` is a range, and each car gets a random value from it.
 *
 * To hear a distance without waiting, use the "nearer" and "further" buttons in `/sounds.html`.
 */
type Range = [least: number, most: number];

export const DISTANT_CARS = {
  /** Seconds before the first one of the evening. */
  first: [20, 45] as Range,
  /** Seconds from one to the next. Smaller numbers, more cars. */
  between: [60, 150] as Range,
  /**
   * How far away they are: 0 is across the clearing, 1 is the other side of the valley. Further
   * is quieter and more muffled, with more echo.
   */
  distance: [0.5, 0.8] as Range,
  /** All of them louder or quieter, wherever they are. 2 is twice as much, 0 is a quiet evening. */
  loudness: 1,
  /** Chance that a second car is chasing the first: 0 is never, 1 is always. */
  raceChance: 0.3,
  /** Seconds between those two. */
  raceGap: [1.2, 3] as Range,
};

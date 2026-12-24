import barredOwl1 from './nature/barred-owl-1.mp3';
import barredOwl2 from './nature/barred-owl-2.mp3';
import barredOwl3 from './nature/barred-owl-3.mp3';
import coyotes1 from './nature/coyotes-1.mp3';
import coyotes2 from './nature/coyotes-2.mp3';
import forest from './nature/forest.mp3';
import hornedOwl1 from './nature/horned-owl-1.mp3';
import hornedOwl2 from './nature/horned-owl-2.mp3';

/* Real recordings. Their sources are in SOUNDS.md. */

export const FOREST = {
  url: forest,
  /** The part that joins up with itself. A little more on both sides hides the seam. */
  loop: [0.5, 40.5] as const,
};

export interface Animal {
  name: string;
  calls: string[];
  /** How often it's heard, next to the others. */
  share: number;
  /** From 0, across the clearing, to 1, the other side of the valley. */
  distance: number;
  volume: number;
  /** Chance that another one answers. */
  answers: number;
}

export const ANIMALS: Animal[] = [
  { name: 'barred owl', calls: [barredOwl1, barredOwl2, barredOwl3], share: 3, distance: 0.35, volume: 0.5, answers: 0.4 },
  { name: 'horned owl', calls: [hornedOwl1, hornedOwl2], share: 3, distance: 0.45, volume: 0.6, answers: 0.4 },
  { name: 'coyotes', calls: [coyotes1, coyotes2], share: 2, distance: 0.8, volume: 0.6, answers: 0.15 },
];

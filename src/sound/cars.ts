import { MathUtils } from 'three/webgpu';
import b18c5 from './cars/honda-b18c5.mp3';
import b58 from './cars/bmw-b58.mp3';
import s54 from './cars/bmw-s54.mp3';
import twoJz from './cars/toyota-2jz.mp3';
import fiveVz from './cars/toyota-5vz.mp3';

/* Simulated engines, close up and clean. Where they come from is in SOUNDS.md. */

export interface Car {
  name: string;
  drive: string;
  /** How often it's heard, next to the others. */
  share: number;
}

export const CARS: Car[] = [
  { name: 'Civic with VTEC', drive: b18c5, share: 4 },
  { name: '440i', drive: b58, share: 3 },
  { name: 'M3', drive: s54, share: 3 },
  { name: 'Tacoma', drive: fiveVz, share: 3 },
  { name: 'Supra', drive: twoJz, share: 2 },
];

/** Some backroad between here and the other side of the valley, as in `FarOptions.distance`. */
export const ROAD = { near: 0.55, far: 0.85 };
/** Just under the crickets. If you notice every car, they're too loud. */
export const carVolume = (distance: number) => MathUtils.mapLinear(distance, ROAD.near, ROAD.far, 0.17, 0.09);
/** How far around us it gets while it plays, in radians. */
export const PASSING = { least: 0.5, most: 1.3 };
/** Chance that somebody is trying to keep up with it, and how many seconds behind they are. */
export const RACE = { chance: 0.3, behind: [1.2, 3] } as const;

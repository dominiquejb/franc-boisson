import { DISTANT_CARS } from '../distant-cars';
import b18c5 from './cars/honda-b18c5.mp3';
import b58 from './cars/bmw-b58.mp3';
import s54 from './cars/bmw-s54.mp3';
import twoJz from './cars/toyota-2jz.mp3';
import fiveVz from './cars/toyota-5vz.mp3';
import { between, pick, pickByShare } from './random';
import type { FarOptions } from './speaker';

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

/** Halves with every third of the way to the other side of the valley. */
export const carVolume = (distance: number) => 0.68 * 0.5 ** (distance * 3) * DISTANT_CARS.loudness;
/** How far around us it gets while it plays, in radians. */
export const PASSING = { least: 0.5, most: 1.3 };

export interface DriveBy {
  car: Car;
  options: FarOptions & { volume: number };
}

/** Someone out there is having a better night than their neighbours. What's left out is random. */
export function driveBy({
  car = pickByShare(CARS),
  distance = between(...DISTANT_CARS.distance),
  isRace = Math.random() < DISTANT_CARS.raceChance,
} = {}): DriveBy[] {
  const direction = between(0, Math.PI * 2);
  // Either way along the road.
  const passing = between(PASSING.least, PASSING.most) * (Math.random() < 0.5 ? -1 : 1);
  const send = (car: Car, delay = 0): DriveBy => {
    const volume = carVolume(distance) * between(0.8, 1.1);
    return { car, options: { direction, distance, passing, delay, volume, rate: between(0.95, 1.04) } };
  };
  if (!isRace) return [send(car)];
  return [send(car), send(pick(CARS.filter((other) => other !== car)), between(...DISTANT_CARS.raceGap))];
}

import { seededRandom } from '../scene/random';

/** What makes one player different from the next. */
export interface Look {
  seed: number;
  skin: number;
  hair: number;
  iris: number;
  shirt: number;
  hatColor: number;
  hat: 'tuque' | 'cap' | 'none';
  hairStyle: 'short' | 'mullet' | 'bald';
  facial: 'none' | 'moustache' | 'beard';
  /** Head shape: how wide it is, how heavy at the bottom, and how lumpy. */
  width: number;
  jowls: number;
  lumps: number;
  eyes: number;
  nose: number;
  /** Which tooth is missing, from 0 to 5. Any other number for a full set. */
  missingTooth: number;
}

const SKINS = [0xe8b48c, 0xd99a6c, 0xf0c3a0, 0xb0703f, 0x7d4a2b, 0xc98a5c];
const HAIR = [0x3a2212, 0x1a1412, 0xb5622a, 0xd8b060, 0x8d8a86];
const IRISES = [0x4a7fa5, 0x5a3a1c, 0x4f8a4a, 0x7a5a2a];
const SHIRTS = [0xb3221d, 0x1f5fa8, 0x2f7a3a, 0xd08a1a, 0x7a3a94, 0x20807f];
const HATS = [0xb3221d, 0x1646b8, 0x0f7a3c, 0xe8641b, 0xe04a8b, 0xf2b705];

/** The same number always gives the same face, so only the number has to be sent to others. */
export function lookFrom(seed: number): Look {
  const random = seededRandom(seed * 7919);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random(0, list.length))];
  const hat = pick(['tuque', 'tuque', 'cap', 'none'] as const);
  return {
    seed,
    skin: pick(SKINS),
    hair: pick(HAIR),
    iris: pick(IRISES),
    shirt: pick(SHIRTS),
    hatColor: pick(HATS),
    hat,
    hairStyle: pick(['short', 'mullet', 'mullet', 'bald'] as const),
    facial: pick(['none', 'moustache', 'beard'] as const),
    width: random(0.88, 1.12),
    jowls: random(0.05, 0.32),
    lumps: random(0.5, 1.4),
    eyes: random(0.88, 1.15),
    nose: random(0.8, 1.35),
    missingTooth: Math.floor(random(0, 10)),
  };
}

/** The face everything was drawn with. */
export const FIRST_LOOK: Look = {
  seed: 0, skin: 0xe8b48c, hair: 0x3a2212, iris: 0x4a7fa5, shirt: 0xb3221d, hatColor: 0x1646b8, hat: 'tuque', hairStyle: 'mullet',
  facial: 'none', width: 1, jowls: 0.2, lumps: 1, eyes: 1, nose: 1.1, missingTooth: 3,
};

import { seededRandom } from '../scene/random';

/** What makes one player different from the next. */
export interface Look {
  /** Decides the small things: where the lumps are, how crooked the teeth, which beer. */
  seed: number;
  skin: number;
  hair: number;
  iris: number;
  shirt: number;
  hatColor: number;
  hat: (typeof STYLES.hat)[number];
  hairStyle: (typeof STYLES.hairStyle)[number];
  facial: (typeof STYLES.facial)[number];
  /** Head shape: how wide it is, how heavy at the bottom, and how lumpy. */
  width: number;
  jowls: number;
  lumps: number;
  eyes: number;
  nose: number;
  /** Which tooth is missing, from 0 to 5. Any other number for a full set. */
  missingTooth: number;
}

/** What the game picks from. The builder shows these too. */
export const COLOURS = {
  skin: [0xe8b48c, 0xd99a6c, 0xf0c3a0, 0xb0703f, 0x7d4a2b, 0xc98a5c],
  hair: [0x3a2212, 0x1a1412, 0xb5622a, 0xd8b060, 0x8d8a86],
  iris: [0x4a7fa5, 0x5a3a1c, 0x4f8a4a, 0x7a5a2a],
  shirt: [0xb3221d, 0x1f5fa8, 0x2f7a3a, 0xd08a1a, 0x7a3a94, 0x20807f],
  hatColor: [0xb3221d, 0x1646b8, 0x0f7a3c, 0xe8641b, 0xe04a8b, 0xf2b705],
} as const;

export const STYLES = {
  hat: ['tuque', 'cap', 'none'],
  hairStyle: ['short', 'mullet', 'bald'],
  facial: ['none', 'moustache', 'beard'],
} as const;

/** From the least to the most that the game gives anybody. */
export const RANGES = {
  width: [0.88, 1.12],
  jowls: [0.05, 0.32],
  lumps: [0.5, 1.4],
  eyes: [0.88, 1.15],
  nose: [0.8, 1.35],
} as const;

/** Every seed there is, and how far players can take each trait themselves. Further, and parts come loose. */
export const SEEDS = 9973;
export const LIMITS: Record<keyof typeof RANGES, readonly [number, number]> = {
  width: [0.75, 1.35],
  jowls: [-0.1, 0.55],
  lumps: [0, 2.5],
  eyes: [0.6, 1.45],
  nose: [0.5, 2.2],
};

/** The same number always gives the same face. */
export function lookFrom(seed: number): Look {
  const random = seededRandom(seed * 7919);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random(0, list.length))];
  const hat = pick(['tuque', 'tuque', 'cap', 'none'] as const);
  return {
    seed,
    skin: pick(COLOURS.skin),
    hair: pick(COLOURS.hair),
    iris: pick(COLOURS.iris),
    shirt: pick(COLOURS.shirt),
    hatColor: pick(COLOURS.hatColor),
    hat,
    hairStyle: pick(['short', 'mullet', 'mullet', 'bald'] as const),
    facial: pick(['none', 'moustache', 'beard'] as const),
    width: random(...RANGES.width),
    jowls: random(...RANGES.jowls),
    lumps: random(...RANGES.lumps),
    eyes: random(...RANGES.eyes),
    nose: random(...RANGES.nose),
    missingTooth: Math.floor(random(0, 10)),
  };
}

/** The face everything was drawn with. */
export const FIRST_LOOK: Look = {
  seed: 0, skin: 0xe8b48c, hair: 0x3a2212, iris: 0x4a7fa5, shirt: 0xb3221d, hatColor: 0x1646b8, hat: 'tuque', hairStyle: 'mullet',
  facial: 'none', width: 1, jowls: 0.2, lumps: 1, eyes: 1, nose: 1.1, missingTooth: 3,
};

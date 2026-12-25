import { MathUtils } from 'three/webgpu';

/*
 * How a face and body look at each stage of drunkenness. Everything in between is blended,
 * so this table is the place to make somebody look sillier.
 *
 * "Left" and "right" are the character's own.
 */

export interface Expression {
  /** How open each eye is: 0 closed, 1 wide open. */
  lidLeft: number;
  lidRight: number;
  /** Eyebrow heights, and how much they frown (negative) or plead (positive). */
  browLeft: number;
  browRight: number;
  browTilt: number;
  /** Where each eye wanders off to by itself, in radians: outwards and up. */
  outLeft: number;
  outRight: number;
  upLeft: number;
  upRight: number;
  pupil: number;
  /** How red the eyes are. */
  bloodshot: number;
  /** Red nose and cheeks first, then everything. */
  flush: number;
  /** Greenish around the edges. */
  sick: number;
  mouthWidth: number;
  mouthOpen: number;
  smile: number;
  /** One corner higher than the other. */
  skew: number;
  tongue: number;
  drool: number;
  /** How far the hat has slid down over an eye. */
  hat: number;
  /** How far the shirt has crept up the belly. */
  belly: number;
  /** How high the beer is held. */
  cheers: number;
  /** How much of it is being spilled. */
  tilt: number;
  /** Knees and neck giving up. */
  slump: number;
  sway: number;
  /** Falling asleep on their feet. */
  sleepy: number;
}

interface Stage {
  name: string;
  quote: string;
  look: Expression;
}

/** Evenly spread from sober to fully drunk. The middle one is the line in the game's meter. */
export const STAGES: Stage[] = [
  {
    name: 'À jeun',
    quote: '« Juste une p’tite. »',
    look: {
      lidLeft: 0.72, lidRight: 0.72, browLeft: 0, browRight: 0, browTilt: -0.12,
      outLeft: 0, outRight: 0, upLeft: 0, upRight: 0, pupil: 1, bloodshot: 0, flush: 0, sick: 0,
      mouthWidth: 0.1, mouthOpen: 0.02, smile: -0.15, skew: 0, tongue: 0, drool: 0,
      hat: 0, belly: 0, cheers: 0.15, tilt: 0, slump: 0, sway: 0.03, sleepy: 0,
    },
  },
  {
    name: 'Pompette',
    quote: '« Est bonne en crime! »',
    look: {
      lidLeft: 0.95, lidRight: 0.9, browLeft: 0.7, browRight: 0.5, browTilt: 0.1,
      outLeft: 0, outRight: 0, upLeft: 0, upRight: 0, pupil: 1.2, bloodshot: 0.1, flush: 0.4, sick: 0,
      mouthWidth: 0.15, mouthOpen: 0.28, smile: 1, skew: 0.1, tongue: 0, drool: 0,
      hat: 0.08, belly: 0.1, cheers: 0.6, tilt: 0, slump: 0, sway: 0.18, sleepy: 0,
    },
  },
  {
    name: 'Chaud',
    quote: '« J’T’AIME, MON CHUM! »',
    look: {
      lidLeft: 1.05, lidRight: 0.58, browLeft: 1.3, browRight: 0.1, browTilt: 0.25,
      outLeft: 0.12, outRight: -0.05, upLeft: 0.08, upRight: 0, pupil: 1.5, bloodshot: 0.4, flush: 0.75, sick: 0,
      mouthWidth: 0.18, mouthOpen: 0.75, smile: 1.15, skew: 0.35, tongue: 0.12, drool: 0,
      hat: 0.3, belly: 0.45, cheers: 1, tilt: 0.25, slump: 0.1, sway: 0.45, sleepy: 0,
    },
  },
  {
    name: 'Paqueté',
    quote: '« Chu correck. Chu CORRECK. »',
    look: {
      lidLeft: 0.62, lidRight: 0.3, browLeft: 1, browRight: -0.3, browTilt: 0.45,
      outLeft: 0.45, outRight: 0.2, upLeft: 0.28, upRight: -0.12, pupil: 1.75, bloodshot: 0.8, flush: 1, sick: 0.1,
      mouthWidth: 0.145, mouthOpen: 0.5, smile: 0.1, skew: 1, tongue: 0.55, drool: 0.35,
      hat: 0.65, belly: 0.8, cheers: 0.45, tilt: 0.75, slump: 0.5, sway: 0.8, sleepy: 0.15,
    },
  },
  {
    name: 'Fini raide',
    quote: '« Blllrrrgh. »',
    look: {
      lidLeft: 0.4, lidRight: 0.1, browLeft: 0.7, browRight: -0.5, browTilt: 0.7,
      outLeft: 0.6, outRight: 0.45, upLeft: 0.5, upRight: -0.3, pupil: 1.9, bloodshot: 1, flush: 1.1, sick: 0.75,
      mouthWidth: 0.125, mouthOpen: 0.7, smile: -0.7, skew: 1.2, tongue: 1, drool: 1,
      hat: 1, belly: 1, cheers: 0, tilt: 1, slump: 1, sway: 1, sleepy: 1,
    },
  },
];

/** The closest stage, for its name. */
export const stageAt = (drunkenness: number) => STAGES[Math.round(MathUtils.clamp(drunkenness, 0, 1) * (STAGES.length - 1))];

export function expressionAt(drunkenness: number): Expression {
  const at = MathUtils.clamp(drunkenness, 0, 1) * (STAGES.length - 1);
  const i = Math.min(Math.floor(at), STAGES.length - 2);
  const [from, to] = [STAGES[i].look, STAGES[i + 1].look];
  const mixed = { ...from };
  for (const key of Object.keys(mixed) as (keyof Expression)[]) mixed[key] = MathUtils.lerp(from[key], to[key], at - i);
  return mixed;
}

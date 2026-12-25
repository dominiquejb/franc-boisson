import { MathUtils } from 'three/webgpu';

/*
 * Drunkenness goes from 0 to 1, and its two halves are opposites, as in Kingdom Come:
 * Deliverance 2. A bit drunk is good for you. Too drunk isn't.
 */

/** Where it stops helping. The meter has a line there. */
export const SWEET_SPOT_END = 0.5;
/** Legs refuse to run from here on. */
export const TOO_DRUNK_TO_RUN = 0.75;

/** How much good it does, from 0 to 1. Stays at its best until the end of the good half. */
export const glowOf = (drunkenness: number) => MathUtils.smoothstep(drunkenness, 0, 0.3);

/** How bad it has got, from 0 to 1. Nothing at all in the good half. */
export const troubleOf = (drunkenness: number) =>
  MathUtils.clamp((drunkenness - SWEET_SPOT_END) / (1 - SWEET_SPOT_END), 0, 1);

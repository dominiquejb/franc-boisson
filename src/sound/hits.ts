import { MathUtils } from 'three/webgpu';

/** Floats per hit from `take_hits`: log, x, y, z, speed, and whether it hit wood. */
export const HIT_SIZE = 6;
/** A log hitting at this speed is as loud as it gets. */
const HARD_HIT = 4;

/** What a log sounds like when it hits something. The same for whoever dropped it and for the others. */
export function soundOf(log: number, speed: number, isOnWood: boolean) {
  const force = Math.min(1, speed / HARD_HIT);
  // Each log has its own pitch, so choosing one by ear is possible. In theory.
  const pitch = 0.85 + 0.35 * ((log * 0.618) % 1);
  return {
    name: isOnWood ? 'knock' : 'thud',
    volume: 0.12 + 1.1 * force,
    rate: (isOnWood ? pitch : 0.7 + 0.3 * pitch) * MathUtils.randFloat(0.97, 1.03),
  } as const;
}

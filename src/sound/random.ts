import { MathUtils } from 'three/webgpu';

export const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
export const between = MathUtils.randFloat;

/** The ones with a bigger share come up more often. */
export function pickByShare<T extends { share: number }>(list: T[]) {
  let left = Math.random() * list.reduce((sum, { share }) => sum + share, 0);
  return list.find(({ share }) => (left -= share) < 0) ?? list[0];
}

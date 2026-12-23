/** Seeded generator, so the scenery looks the same on every load. */
export function seededRandom(seed: number) {
  return (min = 0, max = 1) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return min + (max - min) * (((t ^ (t >>> 14)) >>> 0) / 2 ** 32);
  };
}

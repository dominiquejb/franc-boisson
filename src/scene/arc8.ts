import * as THREE from 'three/webgpu';
import { LowPoly, type Point } from './low-poly';

/*
 * A low-poly wheel in the style of the Apex ARC-8, tyre included, in metres. It
 * faces +X and is the same all the way round, so it fits both sides of a car.
 */

/** From the axle to the ground, with the wheel resting on one of its flat sides. */
export const ARC8_RADIUS = 0.34;

const SIDES = 16;
const RIM = 0.258;
/** Inner edge of the lip, where the spokes end. */
const LIP = 0.236;
/** Eight spokes, each splitting into two arms. */
const SPOKES = 8;
/** At the rim, each arm runs beside one from the next spoke, this far from the line between them. */
const PAIR_ANGLE = THREE.MathUtils.degToRad(8.2);
const HUB_FACE = 0.082;
const RIM_FACE = 0.117;

const rubber = flat(0x15161a, 0.9);
const silver = flat(0xa6aab2, 0.35);
const barrel = flat(0x3f4248, 0.5);
const dark = flat(0x0b0c0e, 0.5);

export function createArc8(): THREE.Group {
  const wheel = new LowPoly({});
  const lathe = (material: THREE.Material, profile: [radius: number, x: number][], sides = SIDES) => {
    const points = profile.map(([radius, x]) => new THREE.Vector2(radius, x));
    const ring = new THREE.LatheGeometry(points, sides).rotateY(Math.PI / sides);
    wheel.add(material, ring.rotateZ(-Math.PI / 2));
  };

  const tread = ARC8_RADIUS / Math.cos(Math.PI / SIDES);
  lathe(rubber, [
    [RIM, -0.12], [0.322, -0.125], [tread, -0.095], [tread, 0.095], [0.322, 0.125], [RIM, 0.12],
  ]);
  lathe(silver, [[RIM, 0.118], [RIM - 0.004, 0.13], [LIP, 0.124]]);
  lathe(barrel, [[LIP, 0.124], [LIP - 0.008, 0.085], [LIP - 0.014, -0.03]]);
  lathe(dark, [[LIP - 0.014, -0.03], [0, -0.03]]);

  // The hub, scalloped between the spokes.
  const step = (Math.PI * 2) / SPOKES;
  const hub = (grow: number, x: number) =>
    Array.from({ length: SPOKES }, (_, i) => [
      around(0.078 + grow, i * step, x),
      around(0.116 + grow, (i + 0.35) * step, x),
      around(0.116 + grow, (i + 0.65) * step, x),
    ]).flat();
  wheel.add(silver, block(hub(0.006, HUB_FACE - 0.035), hub(0, HUB_FACE)));
  for (let i = 0; i < SPOKES; i++) {
    const middle = (i + 0.5) * step;
    for (const side of [-1, 1]) {
      const inner = around(0.106, middle + side * 0.075, HUB_FACE);
      const outer = around(LIP + 0.01, middle + side * (step / 2 - PAIR_ANGLE), RIM_FACE);
      wheel.add(silver, arm(inner, outer));
    }
  }

  // Five bolts around the centre cap.
  const disc = (material: THREE.Material, radius: number, height: number, sides: number, at?: Point) => {
    const shape = new THREE.CylinderGeometry(radius, radius * 1.08, height, sides).rotateZ(-Math.PI / 2);
    wheel.add(material, shape.translate(HUB_FACE + height / 2, at?.[1] ?? 0, at?.[2] ?? 0));
  };
  disc(silver, 0.066, 0.006, 10);
  disc(dark, 0.033, 0.012, 8);
  for (let i = 0; i < 5; i++) disc(dark, 0.0085, 0.01, 6, around(0.05, (i / 5) * Math.PI * 2, 0));
  return wheel.build();
}

/** One arm of a spoke: narrow on its face and wider behind, so its edges catch the light. */
function arm(inner: Point, outer: Point) {
  const along = new THREE.Vector2(outer[1] - inner[1], outer[2] - inner[2]).normalize();
  const outline = (innerWidth: number, outerWidth: number, depth: number): Point[] =>
    (
      [[inner, -innerWidth], [outer, -outerWidth], [outer, outerWidth], [inner, innerWidth]] as const
    ).map(([[x, y, z], width]) => [x - depth, y - (along.y * width) / 2, z + (along.x * width) / 2]);
  return block(outline(0.024, 0.02, 0.032), outline(0.015, 0.011, 0));
}

/** A solid between two outlines, listed anticlockwise as seen from +X. Its back is left open. */
function block(back: Point[], front: Point[]) {
  const positions: number[] = [];
  front.forEach((_, i) => {
    const next = (i + 1) % front.length;
    positions.push(...back[i], ...back[next], ...front[next], ...back[i], ...front[next], ...front[i]);
  });
  const face = front.map(([, y, z]) => new THREE.Vector2(y, z));
  for (const triangle of THREE.ShapeUtils.triangulateShape(face, [])) {
    for (const i of triangle) positions.push(...front[i]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

/** A point around the axle. */
function around(radius: number, angle: number, x: number): Point {
  return [x, radius * Math.cos(angle), radius * Math.sin(angle)];
}

function flat(color: number, roughness: number) {
  return new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });
}

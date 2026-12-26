import * as THREE from 'three/webgpu';
import { LowPoly, type Point } from './low-poly';

/*
 * Parts that the everyday cars share. All in metres, for cars with their nose towards +Z.
 */

const SIDES = 16;
const rubber = flat(0x15161a, 0.9);
const dark = flat(0x0b0c0e, 0.6);
const mirrorGlass = flat(0x3a4656, 0.15);
const underside = new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.DoubleSide });

interface WheelStyle {
  /** From the axle to the ground. */
  radius: number;
  width: number;
  /** Radius of the metal part. */
  rim: number;
  spokes: number;
  spokeWidth: number;
  /** How far each spoke leans round the wheel on its way out, in radians. */
  swirl: number;
  metal: THREE.Material;
}

/** A tyre on a spoked alloy wheel, facing +X. */
export function createWheel(style: WheelStyle): THREE.Group {
  const { radius, width, rim, spokes, spokeWidth, swirl, metal } = style;
  const wheel = new LowPoly({});
  const face = width / 2;
  const lathe = (material: THREE.Material, profile: [radius: number, x: number][]) => {
    const points = profile.map(([r, x]) => new THREE.Vector2(r, x));
    const ring = new THREE.LatheGeometry(points, SIDES).rotateY(Math.PI / SIDES);
    wheel.add(material, ring.rotateZ(-Math.PI / 2));
  };
  // It rests on one of its flat sides.
  const tread = radius / Math.cos(Math.PI / SIDES);
  lathe(rubber, [
    [rim, -face], [tread - 0.02, -face], [tread, 0.03 - face], [tread, face - 0.03], [tread - 0.02, face], [rim, face - 0.005],
  ]);
  lathe(metal, [[rim, face - 0.006], [rim - 0.004, face + 0.003], [rim - 0.022, face - 0.004], [rim - 0.03, face - 0.05]]);
  lathe(dark, [[rim - 0.03, face - 0.05], [0, face - 0.055]]);

  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * Math.PI * 2;
    const inner = new THREE.Vector2(0.03, 0).rotateAround(new THREE.Vector2(), angle);
    const outer = new THREE.Vector2(rim - 0.015, 0).rotateAround(new THREE.Vector2(), angle + swirl);
    const along = outer.clone().sub(inner);
    const spoke = new THREE.BoxGeometry(0.035, along.length(), spokeWidth);
    // Turned about the axle, so that the spoke points from `inner` to `outer`.
    spoke.rotateX(Math.atan2(along.y, along.x));
    wheel.add(metal, spoke.translate(face - 0.024, (inner.x + outer.x) / 2, (inner.y + outer.y) / 2));
  }
  const hub = (material: THREE.Material, r: number, x: number) =>
    wheel.add(material, new THREE.CylinderGeometry(r, r * 1.1, 0.02, 10).rotateZ(-Math.PI / 2).translate(x, 0, 0));
  hub(metal, rim * 0.33, face - 0.008);
  hub(dark, rim * 0.13, face - 0.003);
  return wheel.build();
}

/** Puts a wheel at each corner. */
export function addWheels(car: THREE.Group, wheel: THREE.Group, radius: number, x: number, axles: number[]) {
  for (const z of axles) {
    for (const side of [-1, 1]) {
      const corner = wheel.clone();
      corner.position.set(side * x, radius, z);
      corner.rotation.y = side < 0 ? Math.PI : 0;
      car.add(corner);
    }
  }
}

/** A pair of door mirrors: a six-sided shell, smaller at the front, on a short arm. */
export function addMirrors<Name extends string>(
  body: LowPoly<Name>,
  shell: THREE.Material,
  [x, y, z]: Point,
  [width, height, depth]: Point,
) {
  // Flat sides at the top and bottom.
  const pod = (front: number, back: number, length: number) =>
    new THREE.CylinderGeometry(front, back, length, 6).rotateY(Math.PI / 6).rotateX(Math.PI / 2);
  body.pair(shell, pod(0.36, 0.55, 1).scale(width, height, depth).translate(x, y, z));
  body.pair(mirrorGlass, pod(0.46, 0.46, 0.01).scale(width, height, 1).translate(x, y, z - depth / 2 - 0.002));
  const arm = new THREE.BoxGeometry(width * 0.7, height * 0.3, depth * 0.6);
  body.pair(dark, arm.translate(x - width * 0.6, y - height * 0.38, z));
}

/** Closes off the space around a wheel. `edge` is the edge of its arch. */
export function addWheelWell<Name extends string>(body: LowPoly<Name>, edge: Point[], inner: number) {
  const well = new THREE.PlaneGeometry(1, 1, edge.length - 1, 1);
  const vertices = well.getAttribute('position');
  edge.forEach(([x, y, z], i) => {
    vertices.setXYZ(i, x, y, z);
    vertices.setXYZ(i + edge.length, inner, y, z);
  });
  body.pair(underside, well);
  const [first, last] = [edge[0], edge[edge.length - 1]];
  const top = Math.max(...edge.map(([, y]) => y));
  const bottom = Math.min(first[1], last[1]);
  const wall = new THREE.PlaneGeometry(Math.abs(last[2] - first[2]), top - bottom).rotateY(Math.PI / 2);
  body.pair(underside, wall.translate(inner, (top + bottom) / 2, (first[2] + last[2]) / 2));
}

/** A piece of the car's floor, only there to keep daylight out. */
export function addFloor<Name extends string>(
  body: LowPoly<Name>,
  halfWidth: number,
  from: number,
  to: number,
  y: number,
) {
  const floor = new THREE.PlaneGeometry(halfWidth * 2, to - from).rotateX(-Math.PI / 2);
  body.add(underside, floor.translate(0, y, (from + to) / 2));
}

export function flat(color: number, roughness: number) {
  return new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });
}

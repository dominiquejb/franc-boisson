import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './merge';

type Random = (min?: number, max?: number) => number;

/*
 * Trees that are native to Québec, in early autumn. They're mostly seen as dark shapes
 * against the sky, so each has the outline it's known for. One metre tall until planted.
 */

interface Species {
  /** How many of them there are, compared to the others. */
  share: number;
  height: [min: number, max: number];
  /** How far the branches reach, for a height of 1. */
  reach: number;
  grow: (random: Random) => THREE.BufferGeometry[];
}

const BARK = 0x3a2c20;

const SPECIES: Species[] = [
  // Balsam fir: the Christmas tree, wide and pointy.
  {
    share: 30,
    height: [4.5, 7.5],
    reach: 0.23,
    grow: () => [
      trunk(BARK, 0.024, 0.2),
      cone(0x24371f, 0.23, 0.1, 0.48),
      cone(0x24371f, 0.18, 0.32, 0.68),
      cone(0x24371f, 0.125, 0.53, 0.85),
      cone(0x24371f, 0.07, 0.72, 1),
    ],
  },
  // Black spruce: skinny, scruffy, and with a tuft on top like a used toilet brush.
  {
    share: 28,
    height: [5, 8],
    reach: 0.1,
    grow: (random) => [
      trunk(BARK, 0.014, 0.9),
      cone(0x1b2c24, 0.1, 0.1, 0.36, 5),
      cone(0x1b2c24, 0.08, 0.3, 0.58, 5),
      cone(0x1b2c24, 0.055, 0.52, 0.92, 5),
      blob(0x1b2c24, random, [0, 0.89, 0], [0.033, 0.11, 0.033], false),
    ],
  },
  // Paper birch: white stems, often two from the same foot, under light leaves.
  {
    share: 15,
    height: [5, 7.5],
    reach: 0.24,
    grow: (random) => [
      trunk(0xc9c5b8, 0.016, 0.85, 0.13),
      trunk(0xc9c5b8, 0.013, 0.75, -0.14),
      blob(0x56591f, random, [0.12, 0.76, 0], [0.12, 0.24, 0.13]),
      blob(0x56591f, random, [-0.1, 0.66, 0.02], [0.13, 0.21, 0.12]),
      blob(0x56591f, random, [0.02, 0.6, -0.05], [0.13, 0.15, 0.14]),
    ],
  },
  // Sugar maple: a big round head, already turning red.
  {
    share: 11,
    height: [5, 7],
    reach: 0.33,
    grow: (random) => {
      const leaves = random() < 0.5 ? 0x6e2a14 : 0x70431a;
      return [
        trunk(BARK, 0.034, 0.5),
        blob(leaves, random, [0, 0.67, 0], [0.24, 0.33, 0.24]),
        blob(leaves, random, [0.15, 0.55, 0.06], [0.18, 0.2, 0.18]),
        blob(leaves, random, [-0.14, 0.57, 0.08], [0.18, 0.2, 0.18]),
        blob(leaves, random, [0.01, 0.55, -0.15], [0.19, 0.2, 0.18]),
      ];
    },
  },
  // White pine: taller than the rest, with flat shelves of needles that lean downwind.
  {
    share: 9,
    height: [7.5, 9.5],
    reach: 0.26,
    grow: (random) => [
      trunk(BARK, 0.022, 0.95),
      ...[0.42, 0.55, 0.68, 0.81, 0.93].map((y, i) => {
        const width = 0.17 - i * 0.022;
        const side = i % 2 ? -0.05 : 0.09;
        return blob(0x26402f, random, [side, y, random(-0.04, 0.04)], [width, 0.045, width * 0.75], false);
      }),
    ],
  },
  // Tamarack: the only conifer here that sheds its needles, so it's thin, airy and golden.
  {
    share: 7,
    height: [5, 8],
    reach: 0.17,
    grow: () => [
      trunk(BARK, 0.017, 0.95),
      cone(0x7a6420, 0.17, 0.2, 0.31, 5),
      cone(0x7a6420, 0.145, 0.37, 0.48, 5),
      cone(0x7a6420, 0.11, 0.53, 0.63, 5),
      cone(0x7a6420, 0.075, 0.68, 0.78, 5),
      cone(0x7a6420, 0.04, 0.82, 1, 5),
    ],
  },
];

const TOTAL = SPECIES.reduce((sum, { share }) => sum + share, 0);

export function pickSpecies(random: Random): Species {
  let left = random(0, TOTAL);
  return SPECIES.find(({ share }) => (left -= share) < 0) ?? SPECIES[0];
}

/**
 * One tree, standing where `pose` says. No two are the same shade. The whole forest becomes
 * a single mesh, which costs the processor no more than one tree would.
 */
export function plant(species: Species, pose: THREE.Matrix4, random: Random) {
  const tree = mergeGeometries(species.grow(random));
  const colors = tree.getAttribute('color').array;
  const shade = random(0.75, 1.25);
  for (let i = 0; i < colors.length; i++) colors[i] *= shade;
  return tree.applyMatrix4(pose);
}

export function createForest(trees: THREE.BufferGeometry[]) {
  // The wind effect in src/visuals/world.ts copies these settings.
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const forest = new THREE.Mesh(mergeGeometries(trees), material);
  // It's all around, so it's always in view.
  forest.frustumCulled = false;
  return forest;
}

/** Leaves and branches come in pieces of a single colour. */
export function piece(color: number, geometry: THREE.BufferGeometry) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  paint(flat, new THREE.Color(color));
  return flat;
}

/** Without ends, as nobody sees them. It can lean to one side on its way up. */
function trunk(color: number, radius: number, top: number, lean = 0) {
  const stem = new THREE.CylinderGeometry(radius * 0.45, radius, top, 5, 1, true).translate(0, top / 2, 0);
  return piece(color, stem.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, lean, 0, 0, 0)));
}

function cone(color: number, radius: number, bottom: number, top: number, sides = 7) {
  return piece(color, new THREE.ConeGeometry(radius, top - bottom, sides).translate(0, (top + bottom) / 2, 0));
}

/** A clump of leaves, turned at random unless it has to stay level. */
export function blob(
  color: number,
  random: Random,
  at: [number, number, number],
  size: [number, number, number],
  isTurned = true,
) {
  const clump = new THREE.IcosahedronGeometry(1, 0).rotateY(random(0, Math.PI));
  if (isTurned) clump.rotateX(random(0, Math.PI));
  return piece(color, clump.scale(...size).translate(...at));
}

import * as THREE from 'three/webgpu';
import { seededRandom } from './random';

/** Just past the last tree, from the fire. */
const RADIUS = 43;
const TREES = 120;
/** Up to here they overlap so much that it might as well be solid. */
const THICKET = 5.5;
/** The same three tiers as the real trees: half width, bottom and top, for a height of 1. */
const TIERS = [[0.24, 0.175, 0.625], [0.19, 0.42, 0.82], [0.13, 0.68, 1]];

/**
 * What you see between the trees: more trees. A ring of flat, dark outlines closes off the
 * distance all around, which would take hundreds of real ones.
 */
export function createDeepWoods() {
  const random = seededRandom(21);
  const positions: number[] = [];
  const add = (angle: number, across: number, y: number, radius: number) =>
    positions.push(Math.cos(angle + across / radius) * radius, y, Math.sin(angle + across / radius) * radius);
  const step = (Math.PI * 2) / TREES;
  for (let i = 0; i < TREES; i++) {
    const angle = i * step;
    // Wound to be seen from the inside, like everything here.
    for (const [side, y] of [[0, 0], [1, 0], [1, THICKET], [0, 0], [1, THICKET], [0, THICKET]]) {
      add(angle + side * step, 0, y, RADIUS);
    }
    const height = random(8, 11.5);
    const middle = angle + random(-0.4, 0.4) * step;
    for (const [reach, bottom, top] of TIERS) {
      add(middle, -reach * height, bottom * height, RADIUS - 0.2);
      add(middle, reach * height, bottom * height, RADIUS - 0.2);
      add(middle, 0, top * height, RADIUS - 0.2);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  // Without fog, which would make it as bright as the sky it's there to hide.
  const material = new THREE.MeshBasicMaterial({ color: 0x050914, fog: false, side: THREE.DoubleSide });
  const woods = new THREE.Mesh(shape, material);
  woods.frustumCulled = false;
  return woods;
}

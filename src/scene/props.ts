import * as THREE from 'three/webgpu';
import type { Cooler } from './cooler';
import { mergeFixed } from './merge';
import { seededRandom } from './random';

/** Matches `PropKind` in crates/core/src/layout.rs. */
export const Kind = { Stone: 0, Bench: 1, Stake: 2, BurningLog: 3, Cooler: 4 } as const;
export const STRIDE = 11;

/** Draws the fixed scenery the simulation reports, and puts the cooler in its place. */
export function createProps(data: Float32Array, cooler: Cooler): THREE.Group {
  const random = seededRandom(3);
  const material = (hex: number) =>
    new THREE.MeshStandardMaterial({ color: hex, roughness: 0.95, flatShading: true });
  const stone = material(0x77736c);
  // Shadows are drawn from an object's far side by default. The stones are partly
  // buried, so theirs is underground, which left a lit gap before the shadow.
  stone.shadowSide = THREE.FrontSide;
  const bench = material(0x8a5f3b);
  const stake = material(0x6b4a30);
  const charred = new THREE.MeshStandardMaterial({
    color: 0x0d0806,
    emissive: 0xff5a14,
    emissiveIntensity: 0.07,
    roughness: 1,
    flatShading: true,
  });

  const group = new THREE.Group();
  for (let i = 0; i < data.length; i += STRIDE) {
    const [kind, x, y, z, qx, qy, qz, qw, a, b, c] = data.subarray(i, i + STRIDE);
    if (kind === Kind.Cooler) {
      // Its origin is on the ground rather than in the middle.
      cooler.position.set(x, y - b, z);
      cooler.quaternion.set(qx, qy, qz, qw);
      continue;
    }
    let mesh: THREE.Mesh;
    switch (kind) {
      case Kind.Stone:
        mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(a * 1.08), stone);
        mesh.scale.set(random(0.9, 1.1), random(0.85, 1), random(0.9, 1.1));
        break;
      case Kind.Bench:
        mesh = new THREE.Mesh(new THREE.BoxGeometry(a * 2, b * 2, c * 2), bench);
        break;
      case Kind.Stake:
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(a, a, b * 2, 7), stake);
        break;
      case Kind.BurningLog:
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(a, a, b * 2, 7), charred);
        break;
      default:
        throw new Error(`Unknown prop kind ${kind}`);
    }
    mesh.position.set(x, y, z);
    mesh.quaternion.set(qx, qy, qz, qw);
    // Logs in the fire surround the light, so their shadows would hide it.
    mesh.castShadow = kind !== Kind.BurningLog;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  mergeFixed(group);
  // Its lid moves.
  return group.add(cooler);
}

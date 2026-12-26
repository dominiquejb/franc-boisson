import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BEERS } from '../beers';

/** A tallboy, in metres. It stands on the origin. */
export const CAN_RADIUS = 0.033;
export const CAN_HEIGHT = 0.157;
const SIDES = 12;

interface Options {
  /** Shows the drinking hole. */
  isEmpty?: boolean;
  /** How strongly the cans reflect their made-up surroundings. */
  shine?: number;
  /**
   * Works out the facets beforehand, as the usual way leaves bright specks on their edges.
   * They're too small to see from further away.
   */
  isCloseUp?: boolean;
  /** Which beer each one is, by index. Random if left out. */
  kinds?: number[];
}

/** Random beers, never the same twice in a row. */
export function pickKinds(count: number, random: (min?: number, max?: number) => number) {
  let last = -1;
  return Array.from({ length: count }, () => {
    let pick = Math.floor(random(0, BEERS.length - 1));
    if (pick >= last && last >= 0) pick++;
    return (last = pick);
  });
}

/** Aluminium tallboys at these places, with plain labels in the colours of the beers. */
export function createCans(
  places: THREE.Matrix4[],
  random: (min?: number, max?: number) => number,
  { isEmpty = false, shine = 1, isCloseUp = false, kinds = pickKinds(places.length, random) }: Options = {},
): THREE.InstancedMesh[] {
  const profile = [
    [0, 0.004], [0.024, 0], [CAN_RADIUS, 0.012], [CAN_RADIUS, 0.136], [0.0265, 0.151],
    [0.0275, CAN_HEIGHT], [0.025, CAN_HEIGHT], [0.024, 0.153], [0, 0.153],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  let shell: THREE.BufferGeometry = mergeGeometries([
    new THREE.LatheGeometry(profile, SIDES),
    // The tab.
    new THREE.BoxGeometry(0.013, 0.002, 0.024).translate(0, 0.1555, 0.004),
  ]);
  let label: THREE.BufferGeometry = new THREE.CylinderGeometry(0.0334, 0.0334, 0.104, SIDES, 1, true).translate(0, 0.072, 0);
  if (isCloseUp) {
    [shell, label] = [shell, label].map((geometry) => geometry.toNonIndexed());
    for (const geometry of [shell, label]) geometry.computeVertexNormals();
  }

  // Metal is only as good as what it reflects.
  const envMap = createReflections();
  const aluminium = new THREE.MeshStandardMaterial({
    color: 0xd9dce0, metalness: 1, roughness: 0.24, envMap, envMapIntensity: shine, flatShading: !isCloseUp,
  });
  // Printed straight onto the can, so it shines as well.
  const ink = new THREE.MeshStandardMaterial({
    metalness: 0.65, roughness: 0.3, envMap, envMapIntensity: shine, flatShading: !isCloseUp,
  });

  const shells = new THREE.InstancedMesh(shell, aluminium, places.length);
  const labels = new THREE.InstancedMesh(label, ink, places.length);
  const parts: THREE.InstancedMesh[] = [shells, labels];
  if (isEmpty) {
    const hole = new THREE.CylinderGeometry(0.009, 0.009, 0.001, 6).scale(1.2, 1, 1).translate(0, 0.1537, -0.013);
    parts.push(new THREE.InstancedMesh(hole, new THREE.MeshBasicMaterial({ color: 0x020202 }), places.length));
  }
  const tint = new THREE.Color();
  places.forEach((place, i) => {
    for (const part of parts) part.setMatrixAt(i, place);
    labels.setColorAt(i, tint.setHex(BEERS[kinds[i]].color));
  });
  return parts;
}

/** A made-up night around the cans: dark sky, the fire to one side, the lid's lamp above. */
export function createReflections() {
  const [width, height] = [64, 32];
  const data = new Uint16Array(width * height * 4);
  const bump = (at: number, middle: number, size: number) =>
    Math.exp(-(((at - middle) / size) ** 2));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [u, up] = [x / width, y / height];
      const fire = 2.2 * bump(u, 0.3, 0.07) * bump(up, 0.55, 0.16);
      const lamp = 3 * bump(up, 0.8, 0.07) * (bump(u, 0.75, 0.13) + bump(u, 0.45, 0.05));
      const sky = 0.1 + 0.25 * up;
      const rgb = [
        sky * 0.7 + fire + lamp * 0.9,
        sky * 0.85 + fire * 0.5 + lamp * 0.96,
        sky * 1.2 + fire * 0.18 + lamp,
      ];
      const at = (y * width + x) * 4;
      rgb.forEach((value, i) => (data[at + i] = THREE.DataUtils.toHalfFloat(value)));
      data[at + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

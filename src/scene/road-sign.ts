import * as THREE from 'three/webgpu';
import { texture } from 'three/tsl';

/** The road that the driveway comes from, in the yard's frame: where they meet, and its direction. */
const ROAD = { x: 5.3, z: -17.5, turn: 0.32, length: 110, width: 6.4 };
/** Beside the driveway, before the road. */
const SIGN = { x: 8.5, z: -11.5, width: 2.7, height: 0.95, bottom: 1.35 };
/** Trees here would hide the sign from the cars. */
const CLEARING = { left: 5, right: 11.2, back: -13, front: -3 };

/** Road paint has tiny glass beads in it, which is all anyone sees of this road at night. */
const PAINT_SHINE = 0.22;

/** Whether a tree here, in the yard's frame, would stand on the road or hide its sign. */
export function isByTheRoad({ x, z }: THREE.Vector3, reach: number) {
  const { left, right, back, front } = CLEARING;
  const isInClearing = x > left - reach && x < right + reach && z > back - reach && z < front + reach;
  const { sin, cos } = Math;
  const offRoad = Math.abs((x - ROAD.x) * sin(ROAD.turn) + (z - ROAD.z) * cos(ROAD.turn));
  return isInClearing || offRoad < ROAD.width / 2 + 0.6 + reach;
}

/** Just a hint of asphalt between the trees. Nobody knows where it goes. Probably the dépanneur. */
export function createRoad(): THREE.Group {
  const road = new THREE.Group();
  // Shared between strips, as whatever glows is only drawn in one go if it's the same material.
  const flat = (color: number, shine = 0) => {
    const material = new THREE.MeshLambertMaterial({ color, flatShading: true });
    material.emissive.set(color).multiplyScalar(shine);
    return material;
  };
  const lay = (material: THREE.Material, width: number, length: number, x: number, z: number, height: number) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(length, width).rotateX(-Math.PI / 2), material);
    strip.position.set(x, height, z);
    road.add(strip);
  };
  const [asphalt, white, yellow] = [flat(0x5a5d66), flat(0xd0d0c8, PAINT_SHINE), flat(0xe0a818, PAINT_SHINE)];
  lay(asphalt, ROAD.width, ROAD.length, 0, 0, 0.035);
  for (const side of [-1, 1]) lay(white, 0.14, ROAD.length, 0, side * (ROAD.width / 2 - 0.35), 0.06);
  // Passing is allowed, unfortunately.
  for (let x = -ROAD.length / 2; x < ROAD.length / 2; x += 6) lay(yellow, 0.18, 3, x, 0, 0.06);
  road.position.set(ROAD.x, 0, ROAD.z);
  road.rotation.y = ROAD.turn;
  return road;
}

/** The village sign: green with white capitals, on two steel posts, as they are in Québec. */
export function createRoadSign(): THREE.Group {
  const sign = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({ color: 0x83888d, flatShading: true });
  const { width, height, bottom } = SIGN;
  const middle = bottom + height / 2;
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, bottom + height + 0.12, 0.05), steel);
    post.position.set(side * width * 0.32, (bottom + height + 0.12) / 2 - 0.1, -0.06);
    sign.add(post);
  }
  const plate = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.03), steel);
  plate.position.set(0, middle, -0.018);
  const words = texture(drawSign());
  const paint = new THREE.MeshLambertNodeMaterial();
  paint.colorNode = words;
  // Road signs throw light back where it came from, and the only light here is behind the reader.
  paint.emissiveNode = words.mul(0.16);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), paint);
  face.position.set(0, middle, 0.002);
  sign.add(plate, face);
  sign.position.set(SIGN.x, 0, SIGN.z);
  // Turned to the driveway, and no longer straight. Someone backed into it, and nobody saw a thing.
  sign.rotation.set(-0.05, -0.22, 0.055);
  return sign;
}

function drawSign() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.round((canvas.width * SIGN.height) / SIGN.width);
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#00613c';
  ctx.beginPath();
  ctx.roundRect(12, 12, width - 24, height - 24, 26);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 128px "Helvetica Neue", Arial, sans-serif';
  ctx.letterSpacing = '6px';
  ctx.fillText('SAINT-FRANC-', width / 2, height * 0.3, width - 90);
  ctx.fillText('DE-BOISSON', width / 2, height * 0.72, width - 90);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  return map;
}

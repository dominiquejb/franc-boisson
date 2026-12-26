import * as THREE from 'three/webgpu';
import { color, float, mix, mx_noise_float, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './merge';
import { seededRandom } from './random';

/** Where the trees begin, beside the dark side of the cabin. Matches `BIRCH` in crates/core/src/layout.rs, which is its solid part. */
export const BIRCH = new THREE.Vector3(-14.45, 0, -10.2);

const HEIGHT = 7.2;
const RADIUS = { foot: 0.21, top: 0.05 };
/** How far around the trunk the writing goes, as an angle, and where it is. */
const WRITING = { around: 1.7, bottom: 1.24, top: 1.72 };
/** Where the knife is, to the right of the writing. */
const KNIFE = { around: 1.08, height: 1.4 };

const radiusAt = (height: number) => THREE.MathUtils.lerp(RADIUS.foot, RADIUS.top, height / HEIGHT);

/**
 * The one and only Beau bouleau, with the words facing the campfire and the knife still in it.
 * Its leaves are apart, to move with the wind.
 */
export function createBirch(): THREE.Group {
  const birch = new THREE.Group();
  const stem = new THREE.CylinderGeometry(RADIUS.top, RADIUS.foot, HEIGHT, 14, 1, true)
    // It starts at the front, and the seam belongs at the back.
    .rotateY(Math.PI)
    .translate(0, HEIGHT / 2, 0);
  const knife = createKnife();
  const { around, height } = KNIFE;
  knife.position.set(Math.sin(around), 0, Math.cos(around)).multiplyScalar(radiusAt(height)).setY(height);
  // Straight into the bark, then sagging a little under its own weight.
  knife.rotation.set(0.22, around, 0, 'YXZ');
  birch.add(new THREE.Mesh(stem, createBark()), knife);
  birch.position.copy(BIRCH);
  birch.lookAt(0, 0, 0);
  return birch;
}

/** The branches and leaves, high enough to walk under. */
export function createBirchLeaves(): THREE.Mesh {
  const random = seededRandom(8);
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.4;
    const from = 3.3 + i * 0.3;
    const length = 1.45 - i * 0.085;
    const direction = new THREE.Vector3(Math.cos(angle), 0.8, Math.sin(angle)).normalize();
    const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction));
    const branch = new THREE.CylinderGeometry(0.012, 0.035, length, 4, 1, true).translate(0, length / 2, 0);
    parts.push(piece(0x8d877a, branch.applyMatrix4(turn).translate(0, from, 0)));
    const { x, y, z } = direction.multiplyScalar(length);
    const size = 0.72 - i * 0.03;
    parts.push(blob(i % 3 ? 0x5d6124 : 0x7a6a22, random(0, Math.PI), [x, from + y, z], [size, size * 0.62, size]));
  }
  parts.push(blob(0x5d6124, 0, [0, HEIGHT + 0.05, 0], [0.42, 0.6, 0.42]));
  // Where the tree stands is part of the shape, as the wind needs to know.
  const shape = mergeGeometries(parts).translate(BIRCH.x, 0, BIRCH.z);
  const leaves = new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  // The wind moves them outside the bounds of the still shape.
  leaves.frustumCulled = false;
  return leaves;
}

/** Leaves and branches come in pieces of a single colour. */
function piece(color: number, geometry: THREE.BufferGeometry) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  paint(flat, new THREE.Color(color));
  return flat;
}

/** A clump of leaves. */
function blob(color: number, turn: number, at: [number, number, number], size: [number, number, number]) {
  const clump = new THREE.IcosahedronGeometry(1, 0).rotateY(turn).rotateX(turn * 2);
  return piece(color, clump.scale(...size).translate(...at));
}

/** White paper bark with dark dashes, black at the foot, and the carving cut through to the wood. */
function createBark() {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 });
  // Metres around the trunk, and up it. The ends meet at the back, where nobody looks.
  const around = uv().x.mul(2 * Math.PI * RADIUS.foot);
  const up = uv().y.mul(HEIGHT);
  const dashes = smoothstep(0.44, 0.56, mx_noise_float(vec2(around.mul(8), up.mul(60))));
  const scars = smoothstep(0.42, 0.52, mx_noise_float(vec2(around.mul(3.2), up.mul(6.5)).add(7)));
  const foot = smoothstep(0.1, 0.75, up.add(mx_noise_float(vec2(around.mul(9), up.mul(4))).mul(0.35))).oneMinus();
  const peeling = smoothstep(0.15, 0.6, mx_noise_float(vec2(around.mul(2), up.mul(9)).add(31)));
  const paper = mix(color(0xe4dfd2), color(0xc79f7c), peeling.mul(0.55));

  // The middle of the front is halfway around.
  const across = uv().x.sub(0.5).mul((2 * Math.PI) / WRITING.around).add(0.5);
  const down = up.sub(WRITING.bottom).div(WRITING.top - WRITING.bottom);
  const at = vec2(across, down);
  const inside = across.greaterThan(0).and(across.lessThan(1)).and(down.greaterThan(0)).and(down.lessThan(1)).select(float(1), float(0));
  const carving = texture(drawCarving(), at).mul(inside);
  // Kept clear of marks, or the bark would add letters of its own.
  const clear = smoothstep(0.5, 0.75, vec2(across.sub(0.5), down.sub(0.5).mul(0.9)).length());
  const marks = dashes.mul(0.75).max(scars).mul(clear.mul(0.85).add(0.15)).max(foot.mul(0.9));
  const bark = mix(paper, color(0x17130f), marks);
  // Red: the cut itself. Green: the bark that swelled up around it.
  material.colorNode = mix(mix(bark, vec3(0.32, 0.17, 0.08), carving.g.mul(0.55)), vec3(0.025, 0.012, 0.006), carving.r);
  return material;
}

/** Straight cuts only, as [x, y] with Y down. Nobody carves curves with a penknife. */
const LETTERS: Record<string, { width: number; cuts: [number, number][][] }> = {
  B: { width: 0.62, cuts: [[[0, 0], [0, 1]], [[0, 0], [0.42, 0.1], [0.46, 0.36], [0, 0.48], [0.52, 0.6], [0.5, 0.88], [0, 1]]] },
  e: { width: 0.52, cuts: [[[0.02, 0.7], [0.42, 0.66], [0.36, 0.44], [0.12, 0.42], [0, 0.7], [0.1, 0.97], [0.42, 0.93]]] },
  a: { width: 0.54, cuts: [[[0.42, 0.44], [0.12, 0.42], [0, 0.72], [0.12, 0.98], [0.42, 0.84]], [[0.42, 0.4], [0.44, 1]]] },
  u: { width: 0.56, cuts: [[[0, 0.42], [0.04, 0.88], [0.18, 1], [0.42, 0.86]], [[0.42, 0.4], [0.45, 1]]] },
  b: { width: 0.54, cuts: [[[0, 0], [0.02, 1]], [[0.02, 0.56], [0.28, 0.42], [0.43, 0.68], [0.3, 0.97], [0.02, 1]]] },
  o: { width: 0.54, cuts: [[[0.2, 0.42], [0, 0.66], [0.14, 0.98], [0.38, 0.92], [0.43, 0.6], [0.2, 0.42]]] },
  l: { width: 0.2, cuts: [[[0.04, 0], [0.05, 1]]] },
};

function drawCarving() {
  const canvas = document.createElement('canvas');
  // Close to the shape it has on the trunk.
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = ctx.lineJoin = 'round';
  // Only adds light, so the swollen bark and the cut can overlap.
  ctx.globalCompositeOperation = 'lighter';
  for (const [style, thickness] of [['#0f0', 46], ['#f00', 24]] as const) {
    ctx.strokeStyle = style;
    ctx.lineWidth = thickness;
    write(ctx, 'Beau', 384, 130, 310);
    write(ctx, 'bouleau', 384, 600, 196);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 8;
  return map;
}

function write(ctx: CanvasRenderingContext2D, word: string, middle: number, top: number, size: number) {
  const letters = [...word].map((letter) => LETTERS[letter]);
  let x = middle - (letters.reduce((sum, { width }) => sum + width, 0) * size) / 2;
  for (const [i, { width, cuts }] of letters.entries()) {
    // Beer was involved.
    const y = top + Math.sin(i * 2.3) * size * 0.05;
    for (const cut of cuts) {
      ctx.beginPath();
      for (const [dx, dy] of cut) ctx.lineTo(x + dx * size, y + dy * size);
      ctx.stroke();
    }
    x += width * size;
  }
}

/**
 * An Opinel: a pear-shaped beech handle with a fishtail end, a steel ring, and a blade that's
 * mostly in the tree. The bark is at the origin and the handle points along +Z.
 */
function createKnife() {
  const knife = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0xc98a45, flatShading: true });
  const steel = new THREE.MeshLambertMaterial({ color: 0xc4c8cc, flatShading: true });
  const slot = new THREE.MeshLambertMaterial({ color: 0x2a1c10, flatShading: true });
  // [radius, distance from the ring], a little larger than life so it can be seen.
  const outline = [[0, 0], [0.0145, 0], [0.0165, 0.03], [0.02, 0.075], [0.0175, 0.115], [0.0155, 0.135], [0.019, 0.158], [0, 0.15]];
  const handle = new THREE.LatheGeometry(outline.map(([r, d]) => new THREE.Vector2(r, d)), 9).rotateX(Math.PI / 2);
  const start = 0.055;
  knife.add(new THREE.Mesh(handle.scale(0.85, 1.1, 1).translate(0, 0, start), wood));
  const ring = new THREE.CylinderGeometry(0.0175, 0.0165, 0.024, 9).rotateX(Math.PI / 2).translate(0, 0, start + 0.004);
  knife.add(new THREE.Mesh(ring, steel));
  // The groove the blade folds into.
  knife.add(new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.085).translate(0, 0.0205, start + 0.06), slot));
  const blade = new THREE.Shape([[-0.03, -0.004], [start, -0.013], [start, 0.012], [-0.03, 0.01]].map(([x, y]) => new THREE.Vector2(x, y)));
  const flat = new THREE.ExtrudeGeometry(blade, { depth: 0.003, bevelEnabled: false }).translate(0, 0, -0.0015).rotateY(-Math.PI / 2);
  knife.add(new THREE.Mesh(flat, steel));
  return knife;
}

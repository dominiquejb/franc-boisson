import * as THREE from 'three/webgpu';
import { CAN_HEIGHT, CAN_RADIUS, createCans } from './cans';
import { Kind, STRIDE } from './props';
import { seededRandom } from './random';

/** Cans lying on their own, and how far from the fire they got. */
const SCATTERED = 800;
const NEAREST = 1.05;
const FURTHEST = 9;
/** Heaps of cans: where they are, how wide, how high, and how many cans. */
const HEAPS = [
  { x: 0.75, z: 2.95, radius: 0.55, height: 0.3, cans: 110 },
  { x: -2.6, z: 1.7, radius: 0.6, height: 0.36, cans: 130 },
  { x: 3.35, z: 0.55, radius: 0.65, height: 0.42, cans: 160 },
  { x: -1.0, z: -3.3, radius: 0.6, height: 0.34, cans: 110 },
];
const CLEAR_SECONDS = 0.9;

interface Box {
  toLocal: THREE.Matrix4;
  half: THREE.Vector3;
}

/** Last night's empties, all over the camp behind the start menu. */
export class Party extends THREE.Group {
  private readonly cans: THREE.InstancedMesh[];
  private readonly total: number;
  private cleared = 0;

  /** Takes the scenery the simulation reports, to put cans on it rather than in it. */
  constructor(props: Float32Array) {
    super();
    const random = seededRandom(77);
    const places = scatter(props, random);
    // They vanish from the end of the list, so this has them go in no particular order.
    for (let i = places.length - 1; i > 0; i--) {
      const j = Math.floor(random(0, i + 1));
      [places[i], places[j]] = [places[j], places[i]];
    }
    this.total = places.length;
    this.cans = createCans(places, random, { isEmpty: true, shine: 0.16 });
    // The label is most of a can, so it casts the shadow for all of it.
    this.cans[1].castShadow = true;
    for (const part of this.cans) {
      part.receiveShadow = true;
      part.frustumCulled = false;
      this.add(part);
    }
  }

  /** Makes the cans vanish one after another, for a clean start. */
  tidy(delta: number) {
    if (this.cleared >= 1) return;
    this.cleared = Math.min(1, this.cleared + delta / CLEAR_SECONDS);
    for (const part of this.cans) part.count = Math.ceil(this.total * (1 - this.cleared));
    if (this.cleared < 1) return;
    this.removeFromParent();
    for (const part of this.cans) {
      part.geometry.dispose();
      (part.material as THREE.Material).dispose();
      part.dispose();
    }
  }
}

function scatter(props: Float32Array, random: (min?: number, max?: number) => number) {
  const places: THREE.Matrix4[] = [];
  const can = new THREE.Object3D();
  can.rotation.order = 'YXZ';
  const place = (parent?: THREE.Matrix4) => {
    can.updateMatrix();
    places.push(parent ? parent.clone().multiply(can.matrix) : can.matrix.clone());
  };
  const stand = (x: number, y: number, z: number, parent?: THREE.Matrix4) => {
    can.position.set(x, y, z);
    can.rotation.set(0, random(0, Math.PI * 2), 0);
    can.scale.setScalar(1);
    place(parent);
  };
  /** On its side, unless it was stamped flat. */
  const drop = (x: number, z: number) => {
    const turn = random(0, Math.PI * 2);
    const kind = random();
    if (kind < 0.12) {
      stand(x, 0, z);
    } else if (kind < 0.24) {
      can.position.set(x, 0, z);
      can.rotation.set(random(-0.08, 0.08), turn, random(-0.08, 0.08));
      can.scale.set(1.15, random(0.18, 0.4), 1.15);
      place();
    } else {
      // Some are partly crumpled.
      const length = random() < 0.3 ? random(0.65, 0.9) : 1;
      can.position.set(x, CAN_RADIUS, z);
      can.rotation.set(Math.PI / 2, turn, 0);
      // Rolled about its own axis.
      can.rotateY(random(0, Math.PI * 2));
      can.scale.set(1, length, 1);
      place();
    }
  };

  const solid: Box[] = [];
  const pose = new THREE.Matrix4();
  const stakes = new THREE.Box3();
  for (let i = 0; i < props.length; i += STRIDE) {
    const [kind, x, y, z, qx, qy, qz, qw, a, b, c] = props.subarray(i, i + STRIDE);
    const middle = new THREE.Vector3(x, y, z);
    if (kind === Kind.Stake) stakes.expandByPoint(middle);
    if (kind !== Kind.Bench && kind !== Kind.Cooler) continue;
    pose.compose(middle, new THREE.Quaternion(qx, qy, qz, qw), new THREE.Vector3(1, 1, 1));
    const isSeat = kind === Kind.Bench && y - b > 0.2;
    if (!isSeat) solid.push({ toLocal: pose.clone().invert(), half: new THREE.Vector3(a, b, c) });
    // Empties lined up along the seats and the cooler's lid.
    if (!isSeat && kind === Kind.Bench) continue;
    const spots = Math.floor((a * 2 - 0.16) / 0.1);
    for (let spot = 0; spot <= spots; spot++) {
      if (random() < 0.45) continue;
      const along = -a + 0.08 + spot * 0.1 + random(-0.012, 0.012);
      stand(along, b + 0.004, random(-0.75, 0.75) * (c - 0.06), pose);
    }
  }
  const pile = stakes.getCenter(new THREE.Vector3());
  solid.push({
    toLocal: new THREE.Matrix4().makeTranslation(-pile.x, 0, -pile.z),
    half: stakes.getSize(new THREE.Vector3()).multiplyScalar(0.5).add(new THREE.Vector3(0.05, 0, 0.18)),
  });

  const local = new THREE.Vector3();
  const isBlocked = (x: number, z: number) =>
    solid.some(({ toLocal, half }) => {
      local.set(x, 0, z).applyMatrix4(toLocal);
      const margin = CAN_HEIGHT / 2;
      return Math.abs(local.x) < half.x + margin && Math.abs(local.z) < half.z + margin;
    });

  for (const { x, z, radius, height, cans } of HEAPS) {
    for (let i = 0; i < cans; i++) {
      const from = Math.sqrt(random());
      const angle = random(0, Math.PI * 2);
      const [cx, cz] = [x + Math.cos(angle) * from * radius, z + Math.sin(angle) * from * radius];
      if (isBlocked(cx, cz)) continue;
      // Resting on the slope of the heap at any angle.
      const slope = height * (1 - from) ** 0.8;
      can.position.set(cx, CAN_RADIUS + slope * random(0.75, 1), cz);
      can.rotation.set(Math.PI / 2 + random(-0.5, 0.5) * Math.min(1, slope * 8), random(0, Math.PI * 2), 0);
      can.scale.setScalar(1);
      place();
    }
  }

  const taken: [number, number][] = [];
  for (let tries = 0; taken.length < SCATTERED && tries < SCATTERED * 10; tries++) {
    // Thickest around the fire.
    const from = NEAREST + (FURTHEST - NEAREST) * random() ** 1.6;
    const angle = random(0, Math.PI * 2);
    const [x, z] = [Math.cos(angle) * from, Math.sin(angle) * from];
    if (isBlocked(x, z)) continue;
    if (HEAPS.some((heap) => Math.hypot(x - heap.x, z - heap.z) < heap.radius)) continue;
    if (taken.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 0.11)) continue;
    taken.push([x, z]);
    drop(x, z);
  }
  return places;
}

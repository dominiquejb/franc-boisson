import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BEERS } from '../beers';
import { CAN_HEIGHT, createCans, pickKinds } from './cans';
import { seededRandom } from './random';

/*
 * A big cooler full of tallboys, in metres. The front faces +Z, the lid is hinged
 * at the back and the origin is on the ground. Its outside matches `COOLER_HALF` in
 * crates/core/src/layout.rs.
 */
const WIDTH = 1.2;
const DEPTH = 0.62;
const BODY_HEIGHT = 0.58;
const LID_HEIGHT = 0.09;
const WALL = 0.07;
const ICE_LEVEL = 0.42;

const OPEN_ANGLE = -1.8;
const REACH = 2;
/** Walking this far away lets the lid fall shut. */
const CLOSE_DISTANCE = 2.2;
/** How far off a can the player may aim, and how far it then comes out of the ice. */
const AIM = 0.05;
const LIFT = 0.04;
/** How many cans fit in one number, which has to survive as a 32-bit float. */
const BITS = 24;
/** Numbers it takes for all 70 cans. */
export const GONE_LENGTH = 3;

const plastic = (hex: number) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55, flatShading: true });

export class Cooler extends THREE.Group {
  private readonly lid = createLid();
  private readonly stock = createStock();
  private readonly contents = [createIce(), ...this.stock.parts];
  /** Lights the cans from the lid while it's open, as nothing else out here would. */
  private readonly lamp = new THREE.PointLight(0xe4efff, 0, 1.8, 1.6);
  private readonly ray = new THREE.Ray();
  private readonly toLocal = new THREE.Matrix4();
  private readonly outside = new THREE.Box3();
  private readonly hit = new THREE.Vector3();
  /** By the player themself, who keeps it open by standing next to it. */
  private opened = false;
  /** Set to whether somebody else is keeping it open. */
  isHeldOpen = false;
  private isInReach = false;
  private readonly taken = new Set<number>();
  /** The can the player looks at, if they can take it. */
  private aimed?: number;
  private hasBeer = false;
  private readonly top = new THREE.Vector3();
  private readonly pose = new THREE.Matrix4();

  /** Called with which beer it is when the player takes one. */
  onTake?: (kind: number) => void;

  constructor() {
    super();
    this.lid.position.set(0, BODY_HEIGHT + 0.002, -DEPTH / 2);
    this.lamp.position.set(0, BODY_HEIGHT + 0.42, -0.12);
    this.add(createBody(), ...this.contents, this.lid, this.lamp);
  }

  get isOpen() {
    return this.opened || this.isHeldOpen;
  }

  /** Whether this player is keeping it open. */
  get isOpenedHere() {
    return this.opened;
  }

  /** Which cans are gone, as bits in a few whole numbers. */
  get gone() {
    const bits = Array.from({ length: GONE_LENGTH }, () => 0);
    for (const can of this.taken) bits[Math.floor(can / BITS)] += 2 ** (can % BITS);
    return bits;
  }

  /** Takes out the cans that are gone for somebody else. */
  share(gone: readonly number[]) {
    this.stock.places.forEach((_, can) => {
      const isGone = Math.floor(gone[Math.floor(can / BITS)] / 2 ** (can % BITS)) % 2 === 1;
      if (!isGone || this.taken.has(can)) return;
      if (can === this.aimed) this.aimed = undefined;
      this.taken.add(can);
      this.place(can);
    });
  }

  /** What the player can do here, if they are looking at it from close by. */
  get prompt() {
    if (!this.isInReach) return undefined;
    if (!this.isOpen) return 'Click to open the cooler';
    if (this.hasBeer) return 'Finish the one you have first, champion';
    if (this.aimed === undefined) return 'Look at a beer to pick it';
    const { name, percent } = BEERS[this.stock.kinds[this.aimed]];
    return `Click to take: ${name}, ${percent}%`;
  }

  /** Opens the lid or takes the beer looked at. Returns whether the cooler is in reach. */
  use() {
    if (!this.isInReach) return false;
    const can = this.aimed;
    if (!this.isOpen) {
      this.opened = true;
    } else if (can !== undefined) {
      this.aim(undefined);
      this.taken.add(can);
      this.place(can);
      this.onTake?.(this.stock.kinds[can]);
    }
    return true;
  }

  /** Full again, for a new game. */
  restock() {
    const missing = [...this.taken];
    this.taken.clear();
    missing.forEach((can) => this.place(can));
  }

  update(delta: number, camera: THREE.Camera, isPlaying: boolean, hasBeer: boolean) {
    this.hasBeer = hasBeer;
    this.toLocal.copy(this.matrixWorld).invert();
    this.ray.origin.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(this.ray.direction);
    this.ray.applyMatrix4(this.toLocal);
    const { x, z } = this.ray.origin;
    if (Math.hypot(x, z) > CLOSE_DISTANCE) this.opened = false;
    // Whoever opened it can leave without shutting it on someone else's fingers.
    else if (this.isHeldOpen) this.opened = true;

    // The raised lid counts too.
    const height = BODY_HEIGHT + (this.isOpen ? DEPTH : LID_HEIGHT);
    this.outside.min.set(-WIDTH / 2, 0, -DEPTH / 2);
    this.outside.max.set(WIDTH / 2, height, DEPTH / 2);
    const hit = this.ray.intersectBox(this.outside, this.hit);
    this.isInReach = isPlaying && hit !== null && hit.distanceTo(this.ray.origin) < REACH;

    const canTake = this.isInReach && this.isOpen && !hasBeer;
    this.aim(canTake ? this.findCan() : undefined);

    const { rotation } = this.lid;
    rotation.x = THREE.MathUtils.damp(rotation.x, this.isOpen ? OPEN_ANGLE : 0, 7, delta);
    this.lamp.intensity = 0.5 * (rotation.x / OPEN_ANGLE);
    const isShut = Math.abs(rotation.x) < 0.001;
    for (const part of this.contents) part.visible = !isShut;
  }

  /** The can closest to where the player looks. */
  private findCan() {
    let best: number | undefined;
    let closest = AIM;
    this.stock.places.forEach((place, i) => {
      if (this.taken.has(i)) return;
      const distance = this.ray.distanceToPoint(this.top.set(0, CAN_HEIGHT * 0.8, 0).applyMatrix4(place));
      if (distance < closest) [best, closest] = [i, distance];
    });
    return best;
  }

  private aim(can: number | undefined) {
    if (can === this.aimed) return;
    const last = this.aimed;
    this.aimed = can;
    if (last !== undefined) this.place(last);
    if (can !== undefined) this.place(can);
  }

  /** In the ice, a little out of it, or gone. */
  private place(can: number) {
    const { pose, stock } = this;
    pose.copy(stock.places[can]);
    if (this.taken.has(can)) pose.scale(this.top.setScalar(0));
    else if (can === this.aimed) pose.multiply(new THREE.Matrix4().makeTranslation(0, LIFT, 0));
    for (const part of stock.parts) {
      part.setMatrixAt(can, pose);
      part.instanceMatrix.needsUpdate = true;
    }
  }
}

/** A rectangle with its corners cut off, lying flat. */
function ring(halfX: number, halfZ: number, cut: number, y: number, z = 0) {
  const [x, w] = [halfX - cut, halfZ - cut];
  const corners = [
    [halfX, w], [x, halfZ], [-x, halfZ], [-halfX, w],
    [-halfX, -w], [-x, -halfZ], [x, -halfZ], [halfX, -w],
  ];
  return corners.map(([cx, cz]) => new THREE.Vector3(cx, y, cz + z));
}

/** Flat faces from each ring to the next, facing outwards when going up. */
function loft(rings: THREE.Vector3[][], cap?: 'first' | 'last') {
  const triangles: THREE.Vector3[] = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    const [low, high] = [rings[i], rings[i + 1]];
    for (let a = 0; a < low.length; a++) {
      const b = (a + 1) % low.length;
      triangles.push(low[a], high[b], low[b], low[a], high[a], high[b]);
    }
  }
  if (cap) {
    const edge = cap === 'last' ? rings[rings.length - 1] : [...rings[0]].reverse();
    for (let a = 1; a + 1 < edge.length; a++) triangles.push(edge[0], edge[a + 1], edge[a]);
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

function solid(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);

const red = plastic(0xb3201a);
const white = plastic(0xe6e3da);
const grey = plastic(0x3a3d42);

function createBody() {
  const [x, z] = [WIDTH / 2, DEPTH / 2];
  const shell = loft([
    ring(x - 0.04, z - 0.04, 0.04, 0),
    ring(x - 0.03, z - 0.03, 0.04, 0.05),
    ring(x - 0.01, z - 0.01, 0.045, BODY_HEIGHT - 0.06),
  ]);
  const liner = loft([
    ring(x - 0.01, z - 0.01, 0.045, BODY_HEIGHT - 0.06),
    ring(x, z, 0.045, BODY_HEIGHT - 0.05),
    ring(x, z, 0.045, BODY_HEIGHT),
    ring(x - WALL, z - WALL, 0.03, BODY_HEIGHT),
    ring(x - WALL - 0.01, z - WALL - 0.01, 0.03, ICE_LEVEL - 0.15),
  ]);
  const fittings: THREE.BufferGeometry[] = [
    // The catch for the lid, and the drain plug.
    box(0.12, 0.05, 0.02, 0, BODY_HEIGHT - 0.04, z + 0.005),
    box(0.05, 0.05, 0.03, x - 0.16, 0.09, z - 0.02),
  ];
  for (const side of [-1, 1]) {
    for (const end of [-0.11, 0.11]) {
      fittings.push(box(0.05, 0.05, 0.03, side * (x + 0.005), 0.4, end));
    }
    fittings.push(box(0.025, 0.035, 0.25, side * (x + 0.03), 0.4, 0));
  }
  const body = new THREE.Group();
  body.add(solid(shell, red), solid(liner, white), solid(mergeGeometries(fittings), grey));
  return body;
}

/** Its hinge is at the origin, and it's closed when not turned. */
function createLid() {
  const [x, z] = [WIDTH / 2 + 0.005, DEPTH / 2 + 0.005];
  const top = loft(
    [
      ring(x, z, 0.045, 0, DEPTH / 2),
      ring(x, z, 0.045, LID_HEIGHT - 0.03, DEPTH / 2),
      ring(x - 0.04, z - 0.04, 0.04, LID_HEIGHT, DEPTH / 2),
    ],
    'last',
  );
  const inside = loft(
    [
      ring(x - WALL - 0.03, z - WALL - 0.03, 0.03, -0.025, DEPTH / 2),
      ring(x - WALL - 0.015, z - WALL - 0.015, 0.03, 0, DEPTH / 2),
      ring(x, z, 0.045, 0, DEPTH / 2),
    ],
    'first',
  );
  const strip = new THREE.Mesh(
    box(0.7, 0.008, 0.018, 0, -0.027, DEPTH / 2 + 0.12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.45, 1.6) }),
  );
  const lid = new THREE.Group();
  lid.add(
    solid(mergeGeometries([top, inside]), white),
    solid(box(0.16, 0.035, 0.03, 0, 0.03, DEPTH + 0.015), grey),
    strip,
  );
  return lid;
}

function createIce() {
  const random = seededRandom(11);
  const ice = new THREE.MeshStandardMaterial({
    color: 0xbfd6e2, roughness: 0.25, flatShading: true,
  });
  const [halfX, halfZ] = [WIDTH / 2 - WALL - 0.02, DEPTH / 2 - WALL - 0.02];
  const count = 420;
  const cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.026, 0.03), ice, count);
  const cube = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const z = random(-halfZ, halfZ);
    cube.position.set(random(-halfX, halfX), ICE_LEVEL + slope(z) + random(-0.02, 0.012), z);
    cube.rotation.set(random(0, 3), random(0, 3), random(0, 3));
    cube.scale.setScalar(random(0.8, 1.3));
    cube.updateMatrix();
    cubes.setMatrixAt(i, cube.matrix);
  }
  cubes.receiveShadow = true;
  // Fills in below the cubes.
  const bed = new THREE.Mesh(
    new THREE.PlaneGeometry(WIDTH - 2 * WALL, DEPTH - 2 * WALL).rotateX(-Math.PI / 2 + 0.1),
    ice,
  );
  bed.position.y = ICE_LEVEL - 0.015;
  const group = new THREE.Group();
  group.add(bed, cubes);
  return group;
}

/** The contents rise a little towards the back, to show every row. */
const slope = (z: number) => -0.1 * z;

/** Rows of cans stuck in the ice, leaning back to show their labels. */
function createStock() {
  const random = seededRandom(23);
  const places: THREE.Matrix4[] = [];
  const can = new THREE.Object3D();
  const add = () => {
    can.updateMatrix();
    places.push(can.matrix.clone());
  };
  const [columns, rows] = [14, 5];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const z = 0.175 - row * 0.079;
      can.position.set(
        (column - (columns - 1) / 2) * 0.0725 + random(-0.002, 0.002),
        ICE_LEVEL - 0.055 + slope(z) + random(-0.008, 0.008),
        z,
      );
      can.rotation.set(random(-0.56, -0.48), 0, random(-0.03, 0.03));
      // Turned about its own axis, for the tabs.
      can.rotateY(random(0, Math.PI * 2));
      add();
    }
  }
  const kinds = pickKinds(places.length, random);
  return { places, kinds, parts: createCans(places, random, { kinds }) };
}

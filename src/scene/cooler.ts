import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

const LABELS = [
  0xc8201e, 0x1646b8, 0x0f8a3c, 0xf2b705, 0xe8641b, 0x6b2fa0, 0x12a5a8, 0xe04a8b, 0xf0ede2, 0x15171c,
];

const plastic = (hex: number) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55, flatShading: true });

export class Cooler extends THREE.Group {
  private readonly lid = createLid();
  /** Lights the cans from the lid while it's open, as nothing else out here would. */
  private readonly lamp = new THREE.PointLight(0xe4efff, 0, 1.8, 1.6);
  private readonly ray = new THREE.Ray();
  private readonly toLocal = new THREE.Matrix4();
  private readonly outside = new THREE.Box3();
  private readonly hit = new THREE.Vector3();
  private isOpen = false;
  private isInReach = false;

  constructor() {
    super();
    this.lid.position.set(0, BODY_HEIGHT + 0.002, -DEPTH / 2);
    this.lamp.position.set(0, BODY_HEIGHT + 0.42, -0.12);
    this.add(createBody(), createIce(), createCans(), this.lid, this.lamp);
  }

  /** What the player can do here, if they are looking at it from close by. */
  get prompt() {
    if (!this.isInReach) return undefined;
    return this.isOpen ? 'Click to select your beer' : 'Click to open the cooler';
  }

  /** Opens the lid, if it's in reach. Taking a beer out isn't possible yet. */
  use() {
    if (this.isInReach) this.isOpen = true;
    return this.isInReach;
  }

  update(delta: number, camera: THREE.Camera, isPlaying: boolean) {
    this.toLocal.copy(this.matrixWorld).invert();
    this.ray.origin.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(this.ray.direction);
    this.ray.applyMatrix4(this.toLocal);
    const { x, z } = this.ray.origin;
    if (Math.hypot(x, z) > CLOSE_DISTANCE) this.isOpen = false;

    // The raised lid counts too.
    const height = BODY_HEIGHT + (this.isOpen ? DEPTH : LID_HEIGHT);
    this.outside.min.set(-WIDTH / 2, 0, -DEPTH / 2);
    this.outside.max.set(WIDTH / 2, height, DEPTH / 2);
    const hit = this.ray.intersectBox(this.outside, this.hit);
    this.isInReach = isPlaying && hit !== null && hit.distanceTo(this.ray.origin) < REACH;

    const { rotation } = this.lid;
    rotation.x = THREE.MathUtils.damp(rotation.x, this.isOpen ? OPEN_ANGLE : 0, 7, delta);
    this.lamp.intensity = 0.5 * (rotation.x / OPEN_ANGLE);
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

function createCans() {
  const random = seededRandom(23);
  const sides = 12;
  const profile = [
    [0, 0.004], [0.024, 0], [0.033, 0.012], [0.033, 0.136], [0.0265, 0.151],
    [0.0275, 0.157], [0.025, 0.157], [0.024, 0.153], [0, 0.153],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const shell = mergeGeometries([
    new THREE.LatheGeometry(profile, sides),
    // The tab.
    box(0.013, 0.002, 0.024, 0, 0.1555, 0.004),
  ]);
  const label = new THREE.CylinderGeometry(0.0334, 0.0334, 0.104, sides, 1, true).translate(0, 0.072, 0);

  // Metal is only as good as what it reflects.
  const envMap = createReflections();
  const aluminium = new THREE.MeshStandardMaterial({
    color: 0xd9dce0, metalness: 1, roughness: 0.24, envMap, flatShading: true,
  });
  // Printed straight onto the can, so it shines as well.
  const ink = new THREE.MeshStandardMaterial({
    metalness: 0.65, roughness: 0.3, envMap, flatShading: true,
  });

  const places: THREE.Matrix4[] = [];
  const can = new THREE.Object3D();
  const add = () => {
    can.updateMatrix();
    places.push(can.matrix.clone());
  };
  // Rows stuck in the ice, leaning back to show their labels.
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

  const shells = new THREE.InstancedMesh(shell, aluminium, places.length);
  const labels = new THREE.InstancedMesh(label, ink, places.length);
  const tint = new THREE.Color();
  let last = -1;
  places.forEach((place, i) => {
    let pick = Math.floor(random(0, LABELS.length - 1));
    // Never the same twice in a row.
    if (pick >= last && last >= 0) pick++;
    last = pick;
    shells.setMatrixAt(i, place);
    labels.setMatrixAt(i, place);
    labels.setColorAt(i, tint.setHex(LABELS[pick]));
  });
  const cans = new THREE.Group();
  cans.add(shells, labels);
  return cans;
}

/** A made-up night around the cans: dark sky, the fire to one side, the lid's lamp above. */
function createReflections() {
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

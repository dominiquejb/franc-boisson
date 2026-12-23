import * as THREE from 'three/webgpu';

/*
 * A low-poly BMW M4 (F82), in metres, nose towards +Z. The body is a skin
 * stretched over cross-sections. Each section is half the car, from the middle of
 * the underside, out around the side, to the middle of the roof or bonnet.
 */

type Point = [x: number, y: number, z: number];
type Section = Point[];

/** Points of a section, in order. The two left out are the wheel well and side. */
const [FLOOR, SILL, WAIST, SHOULDER, EDGE, CROWN, CENTRE] = [0, 2, 4, 5, 6, 7, 8];

const WHEEL_RADIUS = 0.335;
const REAR_AXLE = -1.29;
const FRONT_AXLE = 1.52;
const GROUND_CLEARANCE = 0.17;

const paint = flat(0x1f5fb8);
const carbon = flat(0x17181b);
const black = flat(0x0c0d0f);
const glass = flat(0x10151c);
const rubber = flat(0x121212);
const alloy = flat(0x8d9096);
const headlight = flat(0xf4efe0);
const tailLight = flat(0x9c1612);
const plate = flat(0xe9edf2);

/** Upper body along the car: [z, waist x, shoulder x y, edge x y, crown y, centre y]. */
const PROFILE = [
  [-2.12, 0.77, 0.69, 0.86, 0.58, 0.935, 0.955, 0.96],
  [-1.72, 0.91, 0.77, 0.87, 0.6, 0.98, 1.02, 1.03],
  [-1.29, 0.935, 0.77, 0.89, 0.6, 1.1, 1.15, 1.17],
  [-0.92, 0.92, 0.76, 0.905, 0.6, 1.19, 1.255, 1.275],
  [-0.35, 0.905, 0.76, 0.9, 0.6, 1.22, 1.3, 1.315],
  [0.25, 0.9, 0.76, 0.885, 0.585, 1.19, 1.245, 1.26],
  [1, 0.895, 0.775, 0.84, 0.64, 0.87, 0.885, 0.905],
  [1.52, 0.92, 0.76, 0.8, 0.61, 0.825, 0.845, 0.87],
  [1.89, 0.89, 0.71, 0.715, 0.56, 0.74, 0.755, 0.775],
  [2.08, 0.8, 0.64, 0.645, 0.5, 0.67, 0.69, 0.705],
];

/** Outline of a wheel arch: [distance from the axle, height]. */
const ARCH = [
  [-0.37, GROUND_CLEARANCE],
  [-0.355, 0.43],
  [-0.25, 0.61],
  [0, 0.7],
  [0.25, 0.61],
  [0.355, 0.43],
  [0.37, GROUND_CLEARANCE],
];

const TAIL: Section = [
  [0, 0.25, -2.2],
  [0.4, 0.25, -2.2],
  [0.52, 0.25, -2.2],
  [0.57, 0.42, -2.32],
  [0.56, 0.68, -2.27],
  [0.53, 0.855, -2.22],
  [0.48, 0.935, -2.24],
  [0.3, 0.96, -2.27],
  [0, 0.965, -2.28],
];

const NOSE: Section = [
  [0, 0.15, 2.22],
  [0.4, 0.15, 2.22],
  [0.5, 0.15, 2.2],
  [0.56, 0.34, 2.29],
  [0.54, 0.53, 2.25],
  [0.5, 0.63, 2.18],
  [0.42, 0.65, 2.19],
  [0.25, 0.66, 2.21],
  [0, 0.665, 2.23],
];

export function createM4(): THREE.Group {
  const mesher = new Mesher();
  const sections = createSections();
  const at = (z: number) => sections.findIndex((section) => section[CENTRE][2] === z);
  const [rearGlass, roofBack, pillar, roofFront, cowl] = [-1.72, -0.92, -0.35, 0.25, 1].map(at);

  for (let i = 0; i + 1 < sections.length; i++) {
    for (let row = FLOOR; row < CENTRE; row++) {
      const isRoof = row >= EDGE && i >= roofBack && i < roofFront;
      const material = row < SILL ? black : isRoof ? carbon : paint;
      mesher.patch(material, sections[i], sections[i + 1], row);
    }
  }
  mesher.cap(paint, TAIL, false);
  mesher.cap(paint, NOSE, true);

  /** Lays a panel just above the skin, given as fractions of one of its patches. */
  const panel = (
    material: THREE.Material,
    [from, to]: [number, number],
    row: number,
    [u0, u1]: [number, number],
    [v0, v1]: [number, number],
  ) => mesher.panel(material, sections[from], sections[to], row, u0, u1, v0, v1);

  // Side windows, split by the central pillar.
  for (let i = at(REAR_AXLE); i < roofFront; i++) {
    const start = i === at(REAR_AXLE) ? 0.25 : 0;
    const end = i + 1 === pillar ? 0.93 : 1;
    panel(glass, [i, i + 1], SHOULDER, [i === pillar ? 0.03 : start, end], [0.12, 0.88]);
  }
  panel(glass, [roofFront, cowl], SHOULDER, [0, 0.72], [0.12, 0.8]);
  // Windscreen and rear window.
  panel(glass, [roofFront, cowl], EDGE, [0.05, 0.95], [0.12, 1]);
  panel(glass, [roofFront, cowl], CROWN, [0.05, 0.95], [0, 1]);
  for (let i = rearGlass; i < roofBack; i++) {
    const ends: [number, number] = [i === rearGlass ? 0.1 : 0, i + 1 === roofBack ? 0.92 : 1];
    panel(glass, [i, i + 1], EDGE, ends, [0.15, 1]);
    panel(glass, [i, i + 1], CROWN, ends, [0, 1]);
  }
  // Lights wrap around the corners.
  panel(tailLight, [0, 1], WAIST, [0, 1], [0.12, 0.86]);
  panel(tailLight, [1, 2], WAIST, [0, 0.35], [0.2, 0.86]);
  const last = sections.length - 1;
  panel(black, [last - 1, last], WAIST, [0, 1], [0.15, 0.88]);
  panel(black, [last - 2, last - 1], WAIST, [0.35, 1], [0.35, 0.88]);

  for (const side of [-1, 1]) {
    // Tail: inner lights, exhausts.
    mesher.box(tailLight, [side * 0.45, 0.765, -2.25], [0.2, 0.12, 0.03]);
    for (const x of [0.33, 0.43]) mesher.tube(alloy, [side * x, 0.27, -2.27], 0.04, 0.16);
    // Nose: kidney grille, twin headlights, outer air intakes.
    mesher.box(alloy, [side * 0.135, 0.555, 2.235], [0.25, 0.18, 0.05]);
    mesher.box(black, [side * 0.135, 0.555, 2.245], [0.22, 0.15, 0.05]);
    mesher.box(black, [side * 0.4, 0.58, 2.215], [0.26, 0.09, 0.03]);
    for (const x of [0.35, 0.46]) mesher.tube(headlight, [side * x, 0.58, 2.225], 0.032, 0.03);
    mesher.box(black, [side * 0.46, 0.31, 2.27], [0.16, 0.15, 0.04]);
    // Door mirrors and the vents behind the front wheels.
    mesher.box(paint, [side * 0.92, 0.94, 0.58], [0.18, 0.11, 0.1]);
    mesher.box(paint, [side * 0.8, 0.89, 0.6], [0.12, 0.03, 0.06]);
    mesher.box(black, [side * 0.89, 0.67, 1.02], [0.03, 0.05, 0.18]);
  }
  mesher.box(black, [0, 0.29, 2.265], [0.68, 0.17, 0.05]);
  mesher.box(black, [0, 0.28, -2.26], [0.95, 0.1, 0.06]);
  mesher.box(paint, [0, 0.955, -2.255], [0.94, 0.03, 0.07]);
  mesher.box(carbon, [0, 1.3, -0.82], [0.025, 0.05, 0.1]);
  // Only at the back, as in Québec.
  mesher.box(plate, [0, 0.72, -2.275], [0.31, 0.16, 0.02]);

  const car = mesher.build();
  for (const z of [REAR_AXLE, FRONT_AXLE]) {
    for (const side of [-1, 1]) {
      const wheel = createWheel();
      wheel.position.set(side * 0.785, WHEEL_RADIUS, z);
      wheel.rotation.y = side < 0 ? Math.PI : 0;
      car.add(wheel);
    }
  }
  return car;
}

function createSections(): Section[] {
  const middle = PROFILE.map(([z]) => ({ z, bottom: GROUND_CLEARANCE }));
  const arches = [REAR_AXLE, FRONT_AXLE].flatMap((axle) =>
    ARCH.map(([offset, bottom]) => ({ z: axle + offset, bottom })),
  );
  // Where both have a section at the axle, the arch wins.
  const stations = [
    ...arches,
    ...middle.filter(({ z }) => !arches.some((arch) => Math.abs(arch.z - z) < 0.01)),
  ].sort((a, b) => a.z - b.z);
  return [TAIL, ...stations.map(({ z, bottom }) => createSection(z, bottom)), NOSE];
}

function createSection(z: number, bottom: number): Section {
  const [, waist, shoulderX, shoulderY, edgeX, edgeY, crownY, centreY] = profileAt(z);
  const isArch = bottom > GROUND_CLEARANCE;
  const sideY = isArch ? Math.max(0.45, bottom + 0.03) : 0.45;
  const nose = THREE.MathUtils.smoothstep(z, 1.89, 2.08);
  const waistY = Math.max(0.69 - nose * 0.15, isArch ? bottom + 0.07 : 0);
  return [
    [0, GROUND_CLEARANCE, z],
    [0.56, bottom, z],
    [waist - 0.025, bottom, z],
    [waist - 0.005, sideY, z],
    [waist, waistY, z],
    [shoulderX, shoulderY, z],
    [edgeX, edgeY, z],
    [0.32, crownY, z],
    [0, centreY, z],
  ];
}

function profileAt(z: number): number[] {
  const next = Math.max(1, PROFILE.findIndex((row) => row[0] >= z));
  const [a, b] = [PROFILE[next - 1], PROFILE[next]];
  const t = (z - a[0]) / (b[0] - a[0]);
  return a.map((value, i) => THREE.MathUtils.lerp(value, b[i], t));
}

/** A wheel with five twin spokes, facing +X. */
function createWheel() {
  const mesher = new Mesher();
  mesher.add(rubber, new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.25, 20));
  const lip = new THREE.CylinderGeometry(0.25, 0.25, 0.02, 20).translate(0, 0.12, 0);
  mesher.add(alloy, lip);
  mesher.add(black, new THREE.CylinderGeometry(0.232, 0.232, 0.02, 20).translate(0, 0.124, 0));
  for (let i = 0; i < 5; i++) {
    for (const spread of [-0.17, 0.17]) {
      const spoke = new THREE.BoxGeometry(0.21, 0.02, 0.028).translate(0.13, 0.135, 0);
      mesher.add(alloy, spoke.rotateY((i / 5) * Math.PI * 2 + spread));
    }
  }
  mesher.add(alloy, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 8).translate(0, 0.14, 0));
  const wheel = mesher.build();
  for (const mesh of wheel.children) mesh.rotation.z = -Math.PI / 2;
  return wheel;
}

function flat(color: number) {
  return new THREE.MeshLambertMaterial({ color, flatShading: true });
}

/** Collects triangles by material, so that each material ends up as one mesh. */
class Mesher {
  private readonly triangles = new Map<THREE.Material, number[]>();

  build(): THREE.Group {
    const group = new THREE.Group();
    for (const [material, positions] of this.triangles) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      group.add(new THREE.Mesh(geometry, material));
    }
    return group;
  }

  add(material: THREE.Material, geometry: THREE.BufferGeometry) {
    const { array } = geometry.toNonIndexed().getAttribute('position');
    this.positions(material).push(...array);
  }

  box(material: THREE.Material, [x, y, z]: Point, [w, h, d]: Point) {
    this.add(material, new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  }

  /** A short tube along Z. */
  tube(material: THREE.Material, [x, y, z]: Point, radius: number, length: number) {
    const tube = new THREE.CylinderGeometry(radius, radius, length, 8).rotateX(Math.PI / 2);
    this.add(material, tube.translate(x, y, z));
  }

  /** Fills between two sections, from point `row` to the next, on both sides. */
  patch(material: THREE.Material, back: Section, front: Section, row: number) {
    this.quad(material, back[row], back[row + 1], front[row + 1], front[row]);
  }

  /** Part of a patch, raised a little. `u` runs forwards and `v` upwards. */
  panel(
    material: THREE.Material,
    back: Section,
    front: Section,
    row: number,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
  ) {
    const [a, b, c, d] = [back[row], back[row + 1], front[row + 1], front[row]].map(
      (p) => new THREE.Vector3(...p),
    );
    const lift = b.clone().sub(a).cross(d.clone().sub(a));
    if (lift.lengthSq() < 1e-9) lift.copy(c).sub(b).cross(a.clone().sub(b));
    lift.setLength(0.006);
    const point = (u: number, v: number): Point => {
      const low = a.clone().lerp(d, u);
      const p = low.lerp(b.clone().lerp(c, u), v).add(lift);
      // Panels that reach the middle of the car must still meet there.
      const isCentre = row + 1 === CENTRE && v === 1;
      return [isCentre ? 0 : p.x, p.y, p.z];
    };
    this.quad(material, point(u0, v0), point(u0, v1), point(u1, v1), point(u1, v0));
  }

  /** Closes one end of the body. */
  cap(material: THREE.Material, section: Section, isFront: boolean) {
    const mirrored = section.map(([x, y, z]): Point => [-x, y, z]);
    for (let i = FLOOR; i < CENTRE; i++) {
      const corners = [section[i], section[i + 1], mirrored[i + 1], mirrored[i]];
      if (!isFront) corners.reverse();
      this.triangle(material, corners[0], corners[1], corners[2]);
      this.triangle(material, corners[0], corners[2], corners[3]);
    }
  }

  private quad(material: THREE.Material, a: Point, b: Point, c: Point, d: Point) {
    const flip = ([x, y, z]: Point): Point => [-x, y, z];
    for (const [p, q, r] of [
      [a, b, c],
      [a, c, d],
    ]) {
      this.triangle(material, p, q, r);
      this.triangle(material, flip(p), flip(r), flip(q));
    }
  }

  private triangle(material: THREE.Material, ...points: [Point, Point, Point]) {
    this.positions(material).push(...points.flat());
  }

  private positions(material: THREE.Material) {
    let list = this.triangles.get(material);
    if (!list) this.triangles.set(material, (list = []));
    return list;
  }
}

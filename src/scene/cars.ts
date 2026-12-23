import * as THREE from 'three/webgpu';

/** Side view as [distance forward, height] points, in metres. */
type Outline = [number, number][];

interface CarModel {
  color: number;
  body: Outline;
  windows: Outline;
  width: number;
  /** Distance of the rear and front axles from the middle. */
  axles: [number, number];
  wheelRadius: number;
  spoiler?: { at: number; height: number };
}

const HATCHBACK: CarModel = {
  color: 0xc8352b,
  body: [[-1.95, 0.3], [1.95, 0.3], [2.0, 0.6], [1.85, 0.75], [0.95, 0.9], [-1.95, 0.92]],
  windows: [[-1.9, 0.9], [1.0, 0.9], [0.3, 1.38], [-1.45, 1.4]],
  width: 1.7,
  axles: [-1.25, 1.28],
  wheelRadius: 0.31,
  spoiler: { at: -1.6, height: 1.42 },
};

const SEDAN: CarModel = {
  color: 0x2f62b5,
  body: [[-2.2, 0.28], [2.2, 0.28], [2.25, 0.58], [2.1, 0.74], [1.05, 0.88], [-2.2, 0.92]],
  windows: [[-1.5, 0.88], [1.1, 0.86], [0.35, 1.34], [-0.85, 1.34]],
  width: 1.75,
  axles: [-1.35, 1.4],
  wheelRadius: 0.33,
  spoiler: { at: -2.05, height: 1.16 },
};

const PICKUP: CarModel = {
  color: 0xb9bcc0,
  body: [[-2.7, 0.5], [2.6, 0.5], [2.65, 0.95], [2.5, 1.12], [1.35, 1.18], [-2.7, 1.18]],
  windows: [[-0.5, 1.16], [1.4, 1.16], [0.85, 1.78], [-0.4, 1.8]],
  width: 1.95,
  axles: [-1.65, 1.7],
  wheelRadius: 0.41,
};

/** Placeholder cars, parked side by side along X with their noses towards +Z. */
export function createParkedCars(): THREE.Group {
  const parked: [CarModel, x: number, z: number, turn: number][] = [
    [HATCHBACK, 0, 0.3, 0.1],
    [SEDAN, 2.6, 0, -0.05],
    [PICKUP, 5.4, -0.4, 0.07],
  ];
  const cars = new THREE.Group();
  for (const [model, x, z, turn] of parked) {
    const car = createCar(model);
    car.position.set(x, 0, z);
    car.rotation.y = turn;
    cars.add(car);
  }
  return cars;
}

const flat = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const glass = flat(0x10151c);
const rubber = flat(0x121212);
const rim = flat(0x9a9a9a);
const headlight = flat(0xf4efe0);
const tailLight = flat(0x8c1410);

function createCar(model: CarModel): THREE.Group {
  const { width, axles, wheelRadius, spoiler } = model;
  const paint = flat(model.color);
  // Built facing +X to match the outlines, then turned to face +Z.
  const car = new THREE.Group();
  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    car.add(mesh);
  };

  add(extrude(model.body, width), paint, 0, 0, 0);
  add(extrude(model.windows, width - 0.24), glass, 0, 0, 0);
  const [back, front] = [model.windows[3], model.windows[2]];
  const roof = new THREE.BoxGeometry(front[0] - back[0] + 0.06, 0.05, width - 0.2);
  add(roof, paint, (front[0] + back[0]) / 2, Math.max(front[1], back[1]) + 0.01, 0);

  const tyre = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.22, 12).rotateX(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(wheelRadius * 0.6, wheelRadius * 0.6, 0.24, 6).rotateX(
    Math.PI / 2,
  );
  for (const x of axles) {
    for (const side of [-1, 1]) {
      const z = side * (width / 2 - 0.08);
      add(tyre, rubber, x, wheelRadius, z);
      add(hub, rim, x, wheelRadius, z);
    }
  }

  const nose = model.body[2];
  const tail = model.body[5];
  for (const side of [-1, 1]) {
    const z = side * (width / 2 - 0.24);
    add(new THREE.BoxGeometry(0.1, 0.13, 0.34), headlight, nose[0] - 0.04, nose[1] - 0.02, z);
    add(new THREE.BoxGeometry(0.06, 0.13, 0.32), tailLight, tail[0], tail[1] - 0.14, z);
  }

  if (spoiler) {
    add(new THREE.BoxGeometry(0.28, 0.04, width - 0.15), paint, spoiler.at, spoiler.height, 0);
    for (const side of [-1, 1]) {
      const support = new THREE.BoxGeometry(0.08, 0.26, 0.04);
      add(support, paint, spoiler.at + 0.05, spoiler.height - 0.13, side * (width / 2 - 0.35));
    }
  }

  car.rotation.y = -Math.PI / 2;
  return new THREE.Group().add(car);
}

function extrude(outline: Outline, width: number) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).translate(
    0,
    0,
    -width / 2,
  );
}

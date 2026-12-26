import * as THREE from 'three/webgpu';
import { color, mix, mx_noise_float, positionWorld, smoothstep } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBirch, createBirchLeaves } from './birch';
import { createParkedCars } from './cars';
import { createFlagpole } from './flag';
import { mergeFixed } from './merge';
import { seededRandom } from './random';
import { createRoad, createRoadSign, isByTheRoad } from './road-sign';
import { createForest, pickSpecies, plant } from './trees';

/**
 * Everything beyond the play area: the ground, the trees, and the yard with all that's built
 * or carved. src/visuals/world.ts counts on these three, in this order.
 */
export function createSurroundings(): THREE.Group {
  const group = new THREE.Group();
  const yard = new THREE.Group();
  const flagpole = createFlagpole();
  // On the cabin's left wall, away from the lamp.
  flagpole.position.set(-2.65, 1.73, 1.1);
  yard.add(createCabin(), createDriveway(), flagpole, createRoad(), createRoadSign());
  yard.position.copy(CABIN);
  yard.lookAt(0, 0, 0);
  // Stays where it is by the campfire, and gets drawn with the rest.
  yard.attach(createBirch());
  mergeFixed(yard);
  group.add(createGround(), createTrees(yard), yard);
  return group;
}

function createGround() {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 1 });
  const patches = mx_noise_float(positionWorld.mul(0.9)).mul(0.5).add(0.5);
  const grain = mx_noise_float(positionWorld.mul(14)).mul(0.25).add(0.85);
  const grass = mix(color(0x2c3a1c), color(0x4a4a26), patches);
  // Bare, trodden earth close to the fire.
  const distance = positionWorld.xz.length().add(patches.mul(0.8));
  material.colorNode = mix(color(0x5b4330), grass, smoothstep(2, 4.2, distance)).mul(grain);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 64).rotateX(-Math.PI / 2), material);
  ground.receiveShadow = true;
  return ground;
}

/**
 * The cabin and driveway share a frame here, with +Z facing the campfire. Matches
 * `YARD` in crates/core/src/layout.rs, as do the solid parts of the cabin and cars.
 */
const CABIN = new THREE.Vector3(-8.5, 0, -11);

/** Gravel areas beside the cabin, in the yard's frame. */
const PARKING = { left: 3.2, right: 11.2, back: -3.4, front: 3.2 };
const LANE = { left: 3.6, right: 7, back: -16, front: -3 };

/** The way to the road from the fire, around the Y axis from +X. */
const ROAD_ANGLE = -1.95;

/** Where the player can walk around the cabin and cars, as in crates/core/src/layout.rs. */
const WALKABLE = { left: -5, right: 12.7, back: -6 };

function createDriveway() {
  const driveway = new THREE.Group();
  const gravel = new THREE.MeshStandardNodeMaterial({ roughness: 1 });
  const grain = mx_noise_float(positionWorld.mul(9)).mul(0.35).add(0.8);
  gravel.colorNode = color(0x6f6a62).mul(grain);
  for (const { left, right, back, front } of [PARKING, LANE]) {
    const patch = new THREE.Mesh(
      new THREE.PlaneGeometry(right - left, front - back).rotateX(-Math.PI / 2),
      gravel,
    );
    patch.position.set((left + right) / 2, 0.02, (front + back) / 2);
    driveway.add(patch);
  }
  const cars = createParkedCars();
  cars.position.set(4.6, 0, 0);
  driveway.add(cars);

  // An outdoor light on the corner of the cabin, or the cars would be lost.
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.4, 0.7) }),
  );
  bulb.position.set(2.85, 2.25, 1.9);
  const light = new THREE.PointLight(0xffc078, 9, 14, 1.6);
  light.position.set(3.2, 2.5, 2.6);
  driveway.add(bulb, light);
  return driveway;
}

/** Whether a tree here would stand in the driveway. */
function isOnDriveway({ x, z }: THREE.Vector3) {
  const margin = 1.3;
  return [PARKING, LANE].some(
    ({ left, right, back, front }) =>
      x > left - margin && x < right + margin && z > back - margin && z < front + margin,
  );
}

/** Whether a tree here would have the player walking through its branches. */
function isInTheWay({ x, z }: THREE.Vector3, reach: number) {
  const { left, right, back } = WALKABLE;
  return x > left - reach && x < right + reach && z > back - reach;
}

function createTrees(yard: THREE.Object3D) {
  const random = seededRandom(5);
  const trees = createBirchLeaves(random);
  const pose = new THREE.Object3D();
  const inYard = new THREE.Vector3();
  for (let i = 0; i < 440; i++) {
    const species = pickSpecies(random);
    // The last ones close the woods behind the road, which is further away.
    const isBehindRoad = i >= 390;
    const angle = isBehindRoad ? ROAD_ANGLE + random(-0.55, 0.55) : random(0, Math.PI * 2);
    const radius = isBehindRoad ? random(34, 48) : 14 + 26 * random() ** 1.3;
    const height = random(...species.height) * (0.8 + radius / 70);
    const reach = species.reach * height;
    pose.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    if (pose.position.distanceTo(CABIN) < 5) continue;
    yard.worldToLocal(inYard.copy(pose.position));
    if (isOnDriveway(inYard) || isByTheRoad(inYard, reach)) continue;
    // In the yard's frame, so nothing past the fire counts.
    if (inYard.z < CABIN.length() && isInTheWay(inYard, reach)) continue;
    pose.scale.set(height * random(0.85, 1.1), height, height * random(0.85, 1.1));
    pose.rotation.set(random(-0.04, 0.04), random(0, Math.PI * 2), random(-0.04, 0.04));
    pose.updateMatrix();
    trees.push(plant(species, pose.matrix, random));
  }
  return createForest(trees);
}

function createCabin() {
  const cabin = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x4a3323, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x20242c, flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.8, 0.3) });
  const [width, height, depth] = [5, 2.4, 3.6];

  // Stacked round logs for the walls.
  const rows = 9;
  const r = height / rows / 2;
  const walls: THREE.BufferGeometry[] = [];
  for (let i = 0; i < rows; i++) {
    const y = r + i * r * 2;
    for (const side of [-1, 1]) {
      walls.push(
        new THREE.CylinderGeometry(r, r, width + 0.4, 6)
          .rotateZ(Math.PI / 2)
          .translate(0, y, (side * depth) / 2),
        new THREE.CylinderGeometry(r, r, depth + 0.4, 6)
          .rotateX(Math.PI / 2)
          .translate((side * width) / 2, y, 0),
      );
    }
  }
  cabin.add(new THREE.Mesh(mergeGeometries(walls), wood));
  // The logs have slits between them, which would show the lit windows from behind.
  const core = new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0);
  cabin.add(new THREE.Mesh(core, dark));

  const gable = new THREE.Shape([
    new THREE.Vector2(-depth / 2 - 0.5, 0),
    new THREE.Vector2(depth / 2 + 0.5, 0),
    new THREE.Vector2(0, 1.7),
  ]);
  const roof = new THREE.ExtrudeGeometry(gable, { depth: width + 0.8, bevelEnabled: false })
    .translate(0, height, -(width + 0.8) / 2)
    .rotateY(Math.PI / 2);
  cabin.add(new THREE.Mesh(roof, dark));

  const front = depth / 2 + r + 0.01;
  const addPanel = (w: number, h: number, x: number, y: number, material: THREE.Material) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), material);
    panel.position.set(x, y, front);
    cabin.add(panel);
  };
  addPanel(0.9, 1.8, 0, 0.9, dark);
  for (const x of [-1.5, 1.5]) {
    addPanel(0.8, 0.7, x, 1.35, glow);
    addPanel(0.05, 0.7, x, 1.35, dark);
    addPanel(0.8, 0.05, x, 1.35, dark);
  }
  // Bars sit just proud of the glass.
  for (const child of cabin.children.slice(-6)) {
    if ((child as THREE.Mesh).material === dark) child.position.z += 0.02;
  }

  return cabin;
}

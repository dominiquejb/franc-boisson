import * as THREE from 'three/webgpu';
import { color, mix, mx_noise_float, positionWorld, smoothstep } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seededRandom } from './random';

/** Everything beyond the play area: ground, tree line and cabin. */
export function createSurroundings(): THREE.Group {
  const group = new THREE.Group();
  group.add(createGround(), createTrees(), createCabin());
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

const CABIN = new THREE.Vector3(-8.5, 0, -11);

function createTrees() {
  const random = seededRandom(5);
  const layers = [
    new THREE.CylinderGeometry(0.03, 0.045, 0.3, 6).translate(0, 0.1, 0),
    new THREE.ConeGeometry(0.24, 0.45, 7).translate(0, 0.4, 0),
    new THREE.ConeGeometry(0.19, 0.4, 7).translate(0, 0.62, 0),
    new THREE.ConeGeometry(0.13, 0.32, 7).translate(0, 0.84, 0),
  ];
  const count = 420;
  const trees = new THREE.InstancedMesh(
    mergeGeometries(layers),
    new THREE.MeshLambertMaterial({ color: 0x24371f, flatShading: true }),
    count,
  );
  const tree = new THREE.Object3D();
  for (let placed = 0; placed < count; ) {
    const angle = random(0, Math.PI * 2);
    const radius = 14 + 26 * random() ** 1.3;
    tree.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    if (tree.position.distanceTo(CABIN) < 5) continue;
    const height = random(4.5, 7.5) * (0.8 + radius / 70);
    tree.scale.set(height * random(0.8, 1.1), height, height * random(0.8, 1.1));
    tree.rotation.set(random(-0.04, 0.04), random(0, Math.PI), random(-0.04, 0.04));
    tree.updateMatrix();
    trees.setMatrixAt(placed++, tree.matrix);
  }
  trees.frustumCulled = false;
  return trees;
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

  cabin.position.copy(CABIN);
  cabin.lookAt(0, 0, 0);
  return cabin;
}

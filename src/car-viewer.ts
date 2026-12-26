import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBmw440i } from './scene/bmw-440i';
import { createCivic } from './scene/civic';
import { createTacoma } from './scene/tacoma';

/*
 * Temporary: shows one car alone, at /car.html on the dev server. It isn't part of
 * the production build. Editing the car reloads the page, which keeps the view.
 */

type Position = [x: number, y: number, z: number];

const VIEWS: Record<string, [from: Position, to: Position]> = {
  1: [[3.6, 1.5, 4.9], [0, 0.6, 0]],
  2: [[-3.6, 1.5, -4.9], [0, 0.6, 0]],
  3: [[7, 0.9, 0], [0, 0.6, 0]],
  4: [[0, 0.8, 6.5], [0, 0.6, 0]],
  5: [[0, 0.8, -6.5], [0, 0.6, 0]],
  6: [[0, 7.5, 0.01], [0, 0.6, 0]],
  7: [[2, 0.45, 1.75], [0.9, 0.36, 1.52]],
};

const CARS = [createBmw440i, createCivic, createTacoma];

const canvas = document.querySelector('canvas')!;
const stats = document.querySelector('span')!;
const renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
await renderer.init();
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
const controls = new OrbitControls(camera, canvas);
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(20, 48).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 1 }),
);
const day = new THREE.Group().add(
  new THREE.HemisphereLight(0xffffff, 0x666666, 1.6),
  sun(0xffffff, 2.6, [4, 7, 5]),
  sun(0xffffff, 1.6, [-5, 4, -6]),
);
// The game's sky, moon and cabin lamp, placed as they are around the parked car.
const lamp = new THREE.PointLight(0xffc078, 9, 14, 1.6);
lamp.position.set(-1.5, 2.5, 2.3);
const night = new THREE.Group().add(
  new THREE.HemisphereLight(0x3a4f86, 0x3a2415, 1.1),
  sun(0x8fa8e0, 0.22, [2.5, 5, -8.2]),
  lamp,
);
scene.add(ground, day, night);

let shown = 0;
let car = new THREE.Group();

const saved = sessionStorage.getItem('car-view');
if (saved) {
  const { from, to, isNight, index = 0 } = JSON.parse(saved);
  showCar(index);
  camera.position.fromArray(from);
  controls.target.fromArray(to);
  setNight(isNight);
} else {
  showCar(0);
  look('1');
  setNight(false);
}
window.addEventListener('pagehide', () => {
  const view = {
    from: camera.position.toArray(),
    to: controls.target.toArray(),
    isNight: night.visible,
    index: shown,
  };
  sessionStorage.setItem('car-view', JSON.stringify(view));
});

window.addEventListener('keydown', ({ key }) => {
  if (key in VIEWS) look(key);
  if (key === 'n') setNight(day.visible);
  if (key === 'c') showCar(shown + 1);
});
window.addEventListener('resize', resize);
resize();
await renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

function showCar(index: number) {
  shown = index % CARS.length;
  scene.remove(car);
  car = CARS[shown]();
  scene.add(car);
  let triangles = 0;
  car.traverse((part) => {
    if (part instanceof THREE.Mesh) triangles += part.geometry.getAttribute('position').count / 3;
  });
  stats.textContent = `${triangles.toLocaleString('en')} triangles`;
}

function look(view: string) {
  const [from, to] = VIEWS[view];
  camera.position.set(...from);
  controls.target.set(...to);
}

function setNight(isNight: boolean) {
  day.visible = !isNight;
  night.visible = isNight;
  scene.background = new THREE.Color(isNight ? 0x0c1630 : 0x8b929c);
}

function resize() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

function sun(color: number, intensity: number, position: Position) {
  const light = new THREE.DirectionalLight(color, intensity);
  light.position.set(...position);
  return light;
}

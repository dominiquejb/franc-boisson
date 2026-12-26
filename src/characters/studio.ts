import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as THREE from 'three/webgpu';

/** From where to look, at what, and how many metres have to fit from side to side. */
export type View = [from: [number, number, number], to: [number, number, number], width: number];

/**
 * A place to look at characters, in good light or as at the camp. `freeWidth` is how much of the
 * window isn't covered, in pixels.
 */
export async function createStudio(canvas: HTMLCanvasElement, freeWidth: () => number) {
  const renderer = new THREE.WebGPURenderer({
    canvas, antialias: true, forceWebGL: new URLSearchParams(location.search).has('webgl'),
  });
  await renderer.init();
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 60);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(14, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4d4334, roughness: 1 }),
  );
  ground.receiveShadow = true;
  const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
  key.position.set(-2.5, 4, 4);
  const rim = new THREE.DirectionalLight(0x9fc0ff, 1.6);
  rim.position.set(3, 3, -4);
  const day = new THREE.Group().add(new THREE.HemisphereLight(0xdfe8ff, 0x7a6650, 1.3), key, rim);
  // As at the camp: the fire in front of them, low, and hardly anything else.
  const fire = new THREE.PointLight(0xff8a3a, 14, 14, 1.7);
  fire.position.set(-0.7, 0.55, 1.9);
  const moon = new THREE.DirectionalLight(0x8fa8e0, 0.35);
  moon.position.set(3, 5, -6);
  const night = new THREE.Group().add(new THREE.HemisphereLight(0x3a4f86, 0x3a2415, 1.1), fire, moon);
  for (const light of [key, fire]) {
    light.castShadow = true;
    light.shadow.mapSize.setScalar(1024);
    light.shadow.bias = -0.002;
    light.shadow.normalBias = 0.02;
  }
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 3, bottom: -3 });
  scene.add(ground, day, night, camera);
  const setNight = (isNight: boolean) => {
    day.visible = !isNight;
    night.visible = isNight;
    scene.background = new THREE.Color(isNight ? 0x070b16 : 0x5d7284);
  };
  setNight(false);

  const orbit = new OrbitControls(camera, canvas);
  orbit.maxPolarAngle = Math.PI * 0.55;
  orbit.maxDistance = 20;
  const view = ([from, to, width]: View) => {
    orbit.target.set(...to);
    const offset = camera.position.set(...from).sub(orbit.target);
    const seen = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (freeWidth() / window.innerHeight);
    offset.setLength(Math.max(offset.length(), width / seen)).add(orbit.target);
    orbit.update();
  };

  const resize = () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  const strength = fire.intensity;
  const render = (time: number) => {
    orbit.update();
    fire.intensity = strength * (1 + 0.1 * Math.sin(time * 11) + 0.08 * Math.sin(time * 17.3));
    renderer.render(scene, camera);
  };
  return { renderer, scene, camera, orbit, view, setNight, render };
}

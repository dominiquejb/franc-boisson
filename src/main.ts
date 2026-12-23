import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import init, { Game } from './wasm/game';
import { Controls } from './controls';
import { Fire } from './scene/fire';
import { Logs } from './scene/logs';
import { createProps } from './scene/props';
import { createSky } from './scene/sky';
import { createSurroundings } from './scene/surroundings';

const SEED = 1;
/** Eye position of someone sitting on the near bench. */
const SEAT = new THREE.Vector3(0, 1.25, 2.5);

const message = document.querySelector<HTMLElement>('#message')!;

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
  const [{ memory }] = await Promise.all([init(), renderer.init()]);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const game = new Game(SEED);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0c1630, 14, 60);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 200);
  camera.position.copy(SEAT);

  const moonlight = new THREE.DirectionalLight(0x8fa8e0, 0.22);
  moonlight.position.set(-3, 5, -8);
  const fire = new Fire();
  const logs = new Logs(game, memory, fire.flameMaterial);
  scene.add(
    new THREE.HemisphereLight(0x3a4f86, 0x3a2415, 1.1),
    moonlight,
    createSky(),
    createSurroundings(),
    createProps(game.props()),
    logs,
    fire,
  );

  const pipeline = new THREE.RenderPipeline(renderer);
  const image = pass(scene, camera).getTextureNode();
  pipeline.outputNode = image.add(bloom(image, 0.35, 0.5, 0.85));

  const resize = () => {
    const { innerWidth, innerHeight } = window;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  // Handy for poking at the simulation from the console.
  if (import.meta.env.DEV) Object.assign(window, { game });

  const controls = new Controls(canvas, camera, game, logs);
  const timer = new THREE.Timer();
  await renderer.setAnimationLoop((now: number) => {
    timer.update(now);
    controls.update();
    game.advance(timer.getDelta());
    const seconds = timer.getElapsed();
    logs.update(seconds, camera);
    fire.update(seconds, timer.getDelta(), game.fire_level(), game.fire_flare(), camera);
    pipeline.render();
  });
  message.textContent = 'Feed the fire: drag a log to carry it · Scroll to move it closer or further · Drag elsewhere to look around';
}

start().catch((error: unknown) => {
  console.error(error);
  message.textContent = 'The game could not start. Try an up-to-date browser with hardware acceleration on.';
});

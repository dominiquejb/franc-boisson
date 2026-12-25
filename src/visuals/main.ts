import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { uniform } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { find } from '../dom';
import { DrunkView } from '../scene/drunk-view';
import { Cooler } from '../scene/cooler';
import { Fire } from '../scene/fire';
import { Logs } from '../scene/logs';
import { createProps } from '../scene/props';
import { createSky } from '../scene/sky';
import { createSurroundings } from '../scene/surroundings';
import init, { Game } from '../wasm/game';
import { Choices, type Effect, EFFECTS, NAMES, PRESETS } from './effects';
import { ScreenEffects } from './screen';
import { buildTower } from './tower';
import { WorldEffects } from './world';

/*
 * For trying out visual effects on the real campsite, at /visuals.html on the dev server.
 * It isn't part of the production build. VISUALS.md says what each effect is for.
 */

type View = [from: [number, number, number], to: [number, number, number]];

const VIEWS: Record<string, View> = {
  1: [[1.9, 1.55, 3.6], [-0.2, 0.75, 0]],
  2: [[1.05, 0.75, 1.5], [0, 0.5, 0]],
  3: [[3.0, 1.75, 4.4], [-1.5, 0.95, -2.5]],
  4: [[1.2, 1.7, -4.4], [-6.0, 1.1, -10.5]],
  5: [[2.5, 0.9, 4.5], [-1, 3.6, -5]],
};
const TOWER = 8;
/** Frames ignored after a change, then frames measured. */
const SETTLE = 15;
const SAMPLE = 30;

async function start() {
  const canvas = document.querySelector('canvas')!;
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    // Add ?webgl to the address to see it as older browsers do.
    forceWebGL: new URLSearchParams(location.search).has('webgl'),
  });
  const [{ memory }] = await Promise.all([init(), renderer.init()]);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  // The same campsite as in src/main.ts, without the player.
  const game = new Game(3);
  buildTower(game, memory, TOWER);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0c1630, 14, 60);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 200);
  const moonlight = new THREE.DirectionalLight(0x8fa8e0, 0.22);
  moonlight.position.set(-3, 5, -8).multiplyScalar(4);
  const fire = new Fire();
  const logs = new Logs(game, memory, fire.flameMaterial);
  const sky = createSky();
  const surroundings = createSurroundings();
  scene.add(
    new THREE.HemisphereLight(0x3a4f86, 0x3a2415, 1.1),
    moonlight, sky, surroundings, createProps(game.props(), new Cooler()), logs, fire,
  );
  const lantern = new THREE.PointLight(0xffd2a0, 3, 4, 1.5);
  lantern.position.set(-0.35, 0.3, 0.1);
  camera.add(lantern);
  scene.add(camera);

  const firelight = fire.children.find((part) => (part as THREE.Light).castShadow) as THREE.PointLight;
  // Too faint to see. Its shadows, from the middle of the tower, shape the fire beams.
  const core = new THREE.PointLight(0xffffff, 0.0001, 0, 2);
  core.position.y = 0.42;
  core.castShadow = true;
  core.shadow.mapSize.set(512, 512);
  core.shadow.camera.near = 0.02;
  core.shadow.camera.far = 6;
  scene.add(core);
  const choices = new Choices();
  const amounts = Object.fromEntries(NAMES.map((name) => [name, uniform(choices.amounts[name])])) as Record<
    Effect, THREE.UniformNode<'float', number>
  >;
  const drunkView = new DrunkView();
  const world = new WorldEffects(scene, moonlight, surroundings, sky, logs, amounts);
  const screen = new ScreenEffects(renderer, scene, camera, firelight, core, drunkView, amounts);

  const orbit = new OrbitControls(camera, canvas);
  orbit.maxPolarAngle = Math.PI * 0.62;
  orbit.maxDistance = 14;
  const look = ([from, to]: View) => {
    camera.position.set(...from);
    orbit.target.set(...to);
    orbit.update();
  };
  look(VIEWS[1]);

  const resize = () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  let isBefore = false;
  let drunkenness = 0;
  let isFirst = true;
  const show = (on: ReadonlySet<Effect>) => {
    world.apply({ on: on as Set<Effect> });
    // The first frame draws the shadows that the beams are made from.
    core.castShadow = isFirst || on.has('beams');
    screen.build(on, drunkenness > 0);
  };
  const refresh = () => show(isBefore ? new Set() : choices.on);

  const rows = createRows(choices, (name) => {
    amounts[name].value = choices.amounts[name];
    // The moon's strength belongs to a light.
    if (name === 'moon') world.apply(choices);
    choices.save();
  }, () => {
    choices.save();
    refresh();
  });

  const drunk = find<HTMLInputElement>('#drunk');
  drunk.addEventListener('input', () => {
    const wasDrunk = drunkenness > 0;
    drunkenness = drunk.valueAsNumber;
    if (wasDrunk !== drunkenness > 0) refresh();
  });

  const hold = (isHeld: boolean) => {
    if (isBefore === isHeld || measuring) return;
    isBefore = isHeld;
    find('#before').classList.toggle('shown', isHeld);
    refresh();
  };
  window.addEventListener('keydown', ({ key, repeat, metaKey, ctrlKey }) => {
    if (repeat || metaKey || ctrlKey) return;
    if (key in VIEWS) look(VIEWS[key]);
    if (key.toLowerCase() === 'b') hold(true);
    if (key.toLowerCase() === 'h') for (const id of ['#panel', '#help']) find(id).classList.toggle('hidden');
  });
  window.addEventListener('keyup', ({ key }) => key.toLowerCase() === 'b' && hold(false));
  window.addEventListener('blur', () => hold(false));

  const copy = find<HTMLButtonElement>('#copy');
  copy.addEventListener('click', async () => {
    await navigator.clipboard.writeText(choices.toString());
    copy.textContent = 'Copied!';
    setTimeout(() => (copy.textContent = 'Copy my choices'), 1500);
  });

  const gpu = new THREE.GPUTimer(renderer);
  let times: number[] = [];
  let measuring = false;
  const frames = (count: number) =>
    new Promise<void>((resolve) => {
      const next = () => (count-- > 0 ? requestAnimationFrame(next) : resolve());
      next();
    });
  /** Milliseconds the graphics card needs for a typical frame with these effects. */
  const costOf = async (on: Effect[]) => {
    show(new Set(on));
    await frames(SETTLE);
    times = [];
    await frames(SAMPLE);
    return times.length ? median(times) : undefined;
  };
  const measure = find<HTMLButtonElement>('#measure');
  measure.addEventListener('click', async () => {
    measuring = measure.disabled = true;
    for (const [i, name] of NAMES.entries()) {
      measure.textContent = `Measuring ${i + 1} of ${NAMES.length}…`;
      // The graphics card speeds up and slows down by itself, so compare with right before and after.
      const before = await costOf([]);
      const cost = await costOf([name]);
      const after = await costOf([]);
      rows.showCost(name, cost === undefined || before === undefined || after === undefined ? undefined : cost - (before + after) / 2);
    }
    measuring = measure.disabled = false;
    measure.textContent = 'Measure each effect';
    refresh();
  });

  const speed = find('#speed');
  const clock = new THREE.Timer();
  let count = 0;
  let since = 0;
  await renderer.setAnimationLoop((now: number) => {
    clock.update(now);
    const delta = Math.min(clock.getDelta(), 0.1);
    orbit.update();
    // The game itself stands still, or the tower would burn down while you make up your mind.
    logs.update(clock.getElapsed(), camera);
    fire.update(delta, game.fire_level(), game.fire_flare(), camera);
    world.update(delta, game.fire_level());
    drunkView.update(delta, drunkenness, camera);
    screen.update(delta, orbit.target);
    gpu.begin();
    screen.render();
    void gpu.end().then((result) => {
      if (!result) return;
      times.push(result.delta);
      if (!measuring && times.length > 60) times.shift();
    });
    if (isFirst) {
      isFirst = false;
      refresh();
    }

    count++;
    if (now - since < 500) return;
    const fps = Math.round((count * 1000) / (now - since));
    const spent = times.length ? `${median(times).toFixed(1)} ms per frame on the graphics card` : 'This browser hides the graphics card time';
    speed.textContent = `${fps} fps · ${canvas.width} × ${canvas.height}\n${spent}`;
    count = 0;
    since = now;
  });
  if (import.meta.env.DEV) Object.assign(window, { choices, game, renderer, scene, camera, orbit });
}

function median(values: number[]) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

/** One row for each effect: a switch, its strength and what it costs. */
function createRows(choices: Choices, onAmount: (name: Effect) => void, onSwitch: () => void) {
  const boxes = new Map<Effect, HTMLInputElement>();
  const costs = new Map<Effect, HTMLElement>();
  const root = find('#effects');
  let lastGroup = '';
  for (const name of NAMES) {
    const [group, title, hint] = EFFECTS[name];
    if (group !== lastGroup) root.append(Object.assign(document.createElement('h2'), { textContent: group }));
    lastGroup = group;
    const row = Object.assign(document.createElement('div'), { className: 'effect', title: hint });
    const label = document.createElement('label');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: choices.on.has(name) });
    box.addEventListener('change', () => {
      choices.on[box.checked ? 'add' : 'delete'](name);
      onSwitch();
    });
    label.append(box, title);
    const amount = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '2', step: '0.05', ariaLabel: `${title} strength` });
    amount.value = String(choices.amounts[name]);
    amount.addEventListener('input', () => {
      choices.amounts[name] = amount.valueAsNumber;
      onAmount(name);
    });
    const cost = Object.assign(document.createElement('span'), { className: 'cost' });
    row.append(label, amount, cost);
    root.append(row);
    boxes.set(name, box);
    costs.set(name, cost);
  }
  for (const [title, names] of Object.entries(PRESETS)) {
    const button = Object.assign(document.createElement('button'), { textContent: title });
    button.addEventListener('click', () => {
      choices.use(names);
      for (const [name, box] of boxes) box.checked = choices.on.has(name);
      onSwitch();
    });
    find('#presets').append(button);
  }
  return {
    showCost(name: Effect, cost: number | undefined) {
      const label = costs.get(name)!;
      label.textContent = cost === undefined ? '?' : `+${Math.max(0, cost).toFixed(1)} ms`;
      label.classList.toggle('heavy', (cost ?? 0) > 2);
    },
  };
}

start().catch((error: unknown) => {
  console.error(error);
  find('#speed').textContent = 'The page could not start. Try an up-to-date browser.';
});

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as THREE from 'three/webgpu';
import { find, setText } from '../dom';
import { Character } from './character';
import { FIRST_LOOK, type Look, lookFrom } from './looks';
import { lookNamed } from './named';
import { STAGES, stageAt } from './stages';

/*
 * For trying out the characters and their drunk faces, at /characters.html on the dev server.
 * It isn't part of the production build.
 */

type View = [from: [number, number, number], to: [number, number, number]];

const VIEWS: Record<string, View> = {
  1: [[0.25, 1.3, 2.1], [0, 1.2, 0]],
  2: [[0.6, 1.25, 3.6], [0, 0.88, 0]],
  3: [[2.6, 1.2, 0.9], [0, 0.95, 0]],
};
const LINE_UP: View = [[0, 1.25, 5.4], [0, 0.95, 0]];
const SPACING = 1.25;
/** Eight ordinary beers make you fully drunk in the game. */
const BEERS = 8;
const DRINK_SECONDS = 14;

async function start() {
  const canvas = document.querySelector('canvas')!;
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
  const studio = new THREE.Group().add(new THREE.HemisphereLight(0xdfe8ff, 0x7a6650, 1.3), key, rim);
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
  scene.add(ground, studio, night, camera);
  const setNight = (isNight: boolean) => {
    studio.visible = !isNight;
    night.visible = isNight;
    scene.background = new THREE.Color(isNight ? 0x070b16 : 0x5d7284);
  };
  setNight(false);

  const orbit = new OrbitControls(camera, canvas);
  orbit.maxPolarAngle = Math.PI * 0.55;
  orbit.maxDistance = 9;
  const view = ([from, to]: View) => {
    camera.position.set(...from);
    orbit.target.set(...to);
    orbit.update();
  };
  view(VIEWS[1]);

  let look: Look = FIRST_LOOK;
  let isLineUp = false;
  let isTalking = false;
  let drunkenness = 0;
  let isDrinking = false;
  let people: Character[] = [];
  let labels: HTMLElement[] = [];
  const names = find('#names');

  const gather = () => {
    for (const person of people) {
      person.removeFromParent();
      person.dispose();
    }
    people = (isLineUp ? STAGES : [undefined]).map((_, i) => {
      const person = new Character(look);
      if (isLineUp) {
        person.drunkenness = i / (STAGES.length - 1);
        person.position.x = (i - (STAGES.length - 1) / 2) * SPACING;
        person.setStaff(Math.round(person.drunkenness * BEERS));
      }
      return person;
    });
    scene.add(...people);
    labels = people.map((_, i) => {
      const label = document.createElement('div');
      if (isLineUp) label.innerHTML = `<b>${STAGES[i].name}</b>${STAGES[i].quote}`;
      return label;
    });
    names.replaceChildren(...labels);
    setDrunk(drunkenness);
  };

  const slider = find<HTMLInputElement>('#drunk');
  const buttons = STAGES.map(({ name }, i) => {
    const button = Object.assign(document.createElement('button'), { textContent: name });
    button.addEventListener('click', () => {
      isDrinking = false;
      setDrunk(i / (STAGES.length - 1));
    });
    find('#stages').append(button);
    return button;
  });
  function setDrunk(value: number) {
    drunkenness = THREE.MathUtils.clamp(value, 0, 1);
    slider.value = String(drunkenness);
    const stage = stageAt(drunkenness);
    buttons.forEach((button, i) => button.classList.toggle('now', STAGES[i] === stage && !isLineUp));
    if (isLineUp) return;
    people[0].drunkenness = drunkenness;
    people[0].setStaff(Math.round(drunkenness * BEERS));
  }
  slider.addEventListener('input', () => {
    isDrinking = false;
    setDrunk(slider.valueAsNumber);
  });

  const toggle = (id: string, change: (isOn: boolean) => void) => {
    const button = find(id);
    button.addEventListener('click', () => {
      const isOn = button.ariaPressed !== 'true';
      button.ariaPressed = String(isOn);
      change(isOn);
    });
  };
  const setLineUp = (isOn: boolean) => {
    isLineUp = isOn;
    find('#all').ariaPressed = String(isOn);
    slider.disabled = isOn;
    gather();
    view(isOn ? LINE_UP : VIEWS[1]);
  };
  toggle('#all', setLineUp);
  toggle('#light', setNight);
  toggle('#talk', (isOn) => (isTalking = isOn));
  find('#hic').addEventListener('click', () => people.forEach((person) => person.hic()));
  find('#drink').addEventListener('click', () => {
    if (isLineUp) setLineUp(false);
    setDrunk(0);
    isDrinking = true;
  });
  find('#other').addEventListener('click', () => {
    look = lookFrom(look.seed + 1);
    gather();
  });
  find('#first').addEventListener('click', () => {
    look = FIRST_LOOK;
    gather();
  });
  const nameBox = find<HTMLInputElement>('#name');
  nameBox.addEventListener('input', () => {
    const named = lookNamed(nameBox.value);
    nameBox.classList.toggle('found', named !== undefined);
    if (!named) return;
    look = named;
    gather();
  });
  for (const button of document.querySelectorAll('#stages button')) {
    button.addEventListener('click', () => isLineUp && setLineUp(false), { capture: true });
  }
  window.addEventListener('keydown', ({ key: pressed, metaKey, ctrlKey }) => {
    if (metaKey || ctrlKey || document.activeElement === nameBox) return;
    if (pressed in VIEWS && !isLineUp) view(VIEWS[pressed]);
    if (pressed.toLowerCase() === 'h') for (const id of ['#panel', '#help']) find(id).classList.toggle('hidden');
  });

  const resize = () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  gather();

  const clock = new THREE.Timer();
  const place = new THREE.Vector3();
  const fireStrength = fire.intensity;
  await renderer.setAnimationLoop((now: number) => {
    clock.update(now);
    const delta = Math.min(clock.getDelta(), 0.1);
    const time = clock.getElapsed();
    orbit.update();
    fire.intensity = fireStrength * (1 + 0.1 * Math.sin(time * 11) + 0.08 * Math.sin(time * 17.3));
    if (isDrinking) {
      setDrunk(drunkenness + delta / DRINK_SECONDS);
      isDrinking = drunkenness < 1;
    }
    for (const [i, person] of people.entries()) {
      person.lookAtPoint.copy(camera.position);
      person.voice = isTalking ? babble(time + i * 3.7, person.drunkenness) : 0;
      person.update(delta);
      if (!isLineUp) continue;
      place.set(person.position.x, -0.12, 0.3).project(camera);
      labels[i].style.left = `${(place.x * 0.5 + 0.5) * window.innerWidth}px`;
      labels[i].style.top = `${(0.5 - place.y * 0.5) * window.innerHeight}px`;
    }
    const { name, quote } = stageAt(drunkenness);
    setText(find('#speed'), isLineUp ? 'From sober to finished' : `${Math.round(drunkenness * 100)}% · ${name}\n${quote}`);
    renderer.render(scene, camera);
  });
  if (import.meta.env.DEV) Object.assign(window, { renderer, scene, camera, orbit, people: () => people, view, setDrunk });
}

/** A made-up voice, until there's a real one: syllables with pauses, slower when drunk. */
function babble(time: number, drunkenness: number) {
  const pace = THREE.MathUtils.lerp(13, 6, drunkenness);
  const pause = Math.sin(time * 1.3) + Math.sin(time * 0.77) > -0.7 ? 1 : 0;
  return pause * Math.max(0, Math.sin(time * pace)) * (0.6 + 0.4 * Math.sin(time * 3.1));
}

start().catch((error: unknown) => {
  console.error(error);
  find('#speed').textContent = 'The page could not start. Try an up-to-date browser.';
});

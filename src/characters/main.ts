import * as THREE from 'three/webgpu';
import { BEERS } from '../beers';
import { find, setText } from '../dom';
import { Character } from './character';
import { COLOURS, FIRST_LOOK, type Look, lookFrom, RANGES } from './looks';
import { lookNamed } from './named';
import { choiceRow, colourRow, type Row, sliderRow, swatchRow } from './rows';
import { fromAddress, toAddress, toLine } from './saved';
import { type Expression, expressionAt, STAGES, stageAt } from './stages';
import { createStudio, type View } from './studio';

/*
 * The character builder, at /characters.html on the dev server: every trait of a character, and
 * everything their face and body do when drunk. It isn't part of the production build.
 */

const VIEWS: Record<string, View> = {
  1: [[0.25, 1.3, 2.4], [0, 1.22, 0], 1.05],
  2: [[0.6, 1.25, 3.6], [0, 0.88, 0], 1.4],
  3: [[2.6, 1.2, 0.9], [0, 0.95, 0], 1.4],
  4: [[-0.5, 1.3, -3.4], [0, 0.9, 0], 1.4],
};
const LINE_UP: View = [[0, 1.25, 5.4], [0, 0.95, 0], 5.7];
const SPACING = 1.05;
/** Eight ordinary beers make you fully drunk in the game. */
const BEERS_TO_THE_FLOOR = 8;
const DRINK_SECONDS = 14;
const MOST_CANS = 30;
const WALK_SPEED = 1.6;
const RUN_SPEED = 4.5;

/** How far each slider goes, which is further than anybody should. */
const HEAD: [key: keyof typeof RANGES, label: string, min: number, max: number][] = [
  ['width', 'Head width', 0.5, 1.8],
  ['jowls', 'Jowls', -0.3, 1],
  ['lumps', 'Lumps', 0, 6],
  ['eyes', 'Eyes', 0.4, 2],
  ['nose', 'Nose', 0.3, 4],
];

const EXPRESSION: [title: string, sliders: [key: keyof Expression, label: string, min: number, max: number][]][] = [
  ['Eyes', [
    ['lidLeft', 'Left lid', 0, 1.2],
    ['lidRight', 'Right lid', 0, 1.2],
    ['outLeft', 'Left out', -0.7, 0.7],
    ['outRight', 'Right out', -0.7, 0.7],
    ['upLeft', 'Left up', -0.7, 0.7],
    ['upRight', 'Right up', -0.7, 0.7],
    ['pupil', 'Pupils', 0.3, 2.2],
    ['bloodshot', 'Bloodshot', 0, 1],
  ]],
  ['Eyebrows', [
    ['browLeft', 'Left height', -1, 3],
    ['browRight', 'Right height', -1, 3],
    ['browTilt', 'Angry or sad', -1, 1],
  ]],
  ['Mouth', [
    ['mouthOpen', 'Open', 0, 1.25],
    ['mouthWidth', 'Width', 0.04, 0.26],
    ['smile', 'Smile', -1.5, 1.5],
    ['skew', 'Crooked', -1.5, 1.5],
    ['tongue', 'Tongue', 0, 1.5],
    ['drool', 'Drool', 0, 2],
  ]],
  ['Skin', [
    ['flush', 'Red', 0, 1.2],
    ['sick', 'Green', 0, 1],
  ]],
  ['Body', [
    ['hat', 'Hat slips', 0, 1.5],
    ['belly', 'Shirt rides up', 0, 1.5],
    ['cheers', 'Beer held high', 0, 1.3],
    ['tilt', 'Beer spills', 0, 1.5],
    ['slump', 'Slump', 0, 1.5],
    ['sway', 'Sway', 0, 1.5],
    ['sleepy', 'Falls asleep', 0, 1],
  ]],
];

async function start() {
  const { renderer, scene, camera, orbit, view, setNight, render } = await createStudio(
    document.querySelector('canvas')!,
    () => window.innerWidth - find('#looks').offsetWidth - find('#mood').offsetWidth,
  );
  view(VIEWS[1]);

  const nameBox = find<HTMLInputElement>('#name');
  let look: Look = FIRST_LOOK;
  let isStale = true;
  let isLineUp = false;
  let isTalking = false;
  let isSpinning = false;
  let isSipping = false;
  let speed = 0;
  let drunkenness = 0;
  let isDrinking = false;
  let beer = 0;
  /** Follows the drunkenness until somebody decides otherwise. */
  let cans: number | undefined;
  let adjusted: Partial<Expression> = {};
  let people: Character[] = [];
  let labels: HTMLElement[] = [];
  const names = find('#names');

  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.085, 0.75, 9).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1, flatShading: true }),
  );
  log.position.set(0, 0.8, 0.5);
  log.castShadow = true;
  log.visible = false;
  scene.add(log);

  /** Everything about them that isn't their looks. */
  const instruct = () => {
    people.forEach((person, i) => {
      person.drunkenness = isLineUp ? i / (STAGES.length - 1) : drunkenness;
      person.adjusted = isLineUp ? undefined : adjusted;
      person.setStaff(cans ?? Math.round(person.drunkenness * BEERS_TO_THE_FLOOR));
      person.setBeer(beer, isSipping);
      person.carried = log.visible && !isLineUp ? log : undefined;
    });
  };

  const gather = () => {
    isStale = false;
    const before = people;
    people = (isLineUp ? STAGES : [undefined]).map((_, i) => {
      const person = new Character(look);
      if (isLineUp) person.position.x = (i - (STAGES.length - 1) / 2) * SPACING;
      if (before[i]) person.takeOver(before[i]);
      person.rotation.y = before[i]?.rotation.y ?? 0;
      return person;
    });
    for (const person of before) {
      person.removeFromParent();
      person.dispose();
    }
    scene.add(...people);
    labels = people.map((_, i) => {
      const label = document.createElement('div');
      if (isLineUp) label.innerHTML = `<b>${STAGES[i].name}</b>${STAGES[i].quote}`;
      return label;
    });
    names.replaceChildren(...labels);
    instruct();
  };

  // Who they are.
  const rows = new Map<keyof Look, Row<never>>();
  const traits = find('#traits');
  const add = <K extends keyof Look>(key: K, row: Row<Look[K]>) => {
    rows.set(key, row);
    traits.append(row.element);
  };
  const title = (parent: HTMLElement, text: string) => parent.append(Object.assign(document.createElement('h2'), { textContent: text }));
  const change = (some: Partial<Look>) => {
    look = { ...look, ...some };
    isStale = true;
    save(false);
  };
  const slider = (key: 'seed' | keyof typeof RANGES, label: string, min: number, max: number, step?: number) => {
    const row = sliderRow(label, { min, max, step, usual: key === 'seed' ? undefined : RANGES[key] }, (value) => change({ [key]: value }), () => {
      row.show(FIRST_LOOK[key]);
      change({ [key]: FIRST_LOOK[key] });
    });
    add(key, row);
  };
  title(traits, 'Colours');
  const colours: [keyof typeof COLOURS, string][] = [['skin', 'Skin'], ['hair', 'Hair'], ['iris', 'Eyes'], ['shirt', 'Shirt'], ['hatColor', 'Hat']];
  for (const [key, label] of colours) add(key, colourRow(label, COLOURS[key], (value) => change({ [key]: value })));
  title(traits, 'Style');
  add('hat', choiceRow('Hat', [['tuque', 'Tuque'], ['cap', 'Cap'], ['none', 'None']], (hat) => change({ hat })));
  add('hairStyle', choiceRow('Hair', [['short', 'Short'], ['mullet', 'Mullet'], ['bald', 'Bald']], (hairStyle) => change({ hairStyle })));
  add('facial', choiceRow('Face', [['none', 'Shaved'], ['moustache', 'Moustache'], ['beard', 'Beard']], (facial) => change({ facial })));
  title(traits, 'Potato');
  for (const args of HEAD) slider(...args);
  slider('seed', 'Which lumps', 0, 200, 1);
  const teeth = [[9, 'No'], [0, '1'], [1, '2'], [2, '3'], [3, '4'], [4, '5'], [5, '6']] as const;
  add('missingTooth', choiceRow<number>('Lost tooth', teeth, (missingTooth) => change({ missingTooth })));

  const showLook = () => {
    // From 6 to 9 they all have a full set.
    const shown = { ...look, missingTooth: look.missingTooth > 5 ? 9 : look.missingTooth };
    for (const [key, row] of rows) row.show(shown[key] as never);
    showKnown();
  };
  const showKnown = () => {
    const isKnown = lookNamed(nameBox.value) !== undefined;
    nameBox.classList.toggle('found', isKnown);
    setText(find('#known'), isKnown ? 'This one is already in named.ts.' : '');
  };
  let saving = 0;
  /** Into the address, where the browser's Back button finds the one before. */
  const save = (isNew: boolean) => {
    const address = `#${toAddress(look, nameBox.value.trim())}`;
    if (address === location.hash) return;
    clearTimeout(saving);
    // Browsers don't like it many times a second.
    if (isNew) history.pushState(null, '', address);
    else saving = setTimeout(() => history.replaceState(null, '', address), 200);
  };
  const become = (next: Look, name = '') => {
    // What's still on its way to the address belongs to the one before.
    clearTimeout(saving);
    history.replaceState(null, '', `#${toAddress(look, nameBox.value.trim())}`);
    look = next;
    nameBox.value = name;
    isStale = true;
    showLook();
    save(true);
  };
  const load = () => {
    const saved = fromAddress(location.hash.slice(1));
    look = saved.look;
    nameBox.value = saved.name;
    isStale = true;
    showLook();
  };
  window.addEventListener('popstate', load);
  load();

  find('#other').addEventListener('click', () => become(lookFrom(1 + Math.floor(Math.random() * 200))));
  find('#first').addEventListener('click', () => become(FIRST_LOOK));
  find('#undo').addEventListener('click', () => history.back());
  nameBox.addEventListener('input', () => {
    const named = lookNamed(nameBox.value);
    if (named) become(named, nameBox.value);
    else save(false);
    showKnown();
  });
  const copy = (id: string, text: () => string) => {
    const button = find<HTMLButtonElement>(id);
    const usual = button.textContent!;
    button.addEventListener('click', async () => {
      const isCopied = await navigator.clipboard.writeText(text()).then(() => true, () => false);
      button.textContent = isCopied ? 'Copied!' : "The browser won't let me";
      setTimeout(() => (button.textContent = usual), 1500);
    });
  };
  copy('#copy-look', () => toLine(look, nameBox.value.trim()));
  copy('#copy-link', () => `${location.origin}${location.pathname}#${toAddress(look, nameBox.value.trim())}`);

  // How they're doing.
  const face = new Map<keyof Expression, Row<number>>();
  for (const [name, sliders] of EXPRESSION) {
    title(find('#expression'), name);
    for (const [key, label, min, max] of sliders) {
      const looks = STAGES.map((stage) => stage.look[key]);
      const usual = [Math.min(...looks), Math.max(...looks)] as const;
      const row = sliderRow(label, { min, max, usual }, (value) => {
        if (isLineUp) setLineUp(false);
        adjusted = { ...adjusted, [key]: value };
        showFace();
      }, () => {
        const { [key]: _, ...rest } = adjusted;
        adjusted = rest;
        showFace();
      });
      face.set(key, row);
      find('#expression').append(row.element);
    }
  }
  const showFace = () => {
    const now = { ...expressionAt(drunkenness), ...adjusted };
    for (const [key, row] of face) {
      row.show(now[key]);
      row.element.classList.toggle('changed', key in adjusted);
    }
    instruct();
  };
  find('#let-go').addEventListener('click', () => {
    adjusted = {};
    showFace();
  });
  copy('#copy-face', () => {
    const now = { ...expressionAt(drunkenness), ...adjusted };
    return `{ ${Object.entries(now).map(([key, value]) => `${key}: ${Math.round(value * 1000) / 1000}`).join(', ')} }`;
  });

  const staff = sliderRow('Staff cans', { min: 0, max: MOST_CANS, step: 1 }, (value) => {
    cans = value;
    staff.element.classList.add('changed');
    instruct();
  }, () => {
    cans = undefined;
    staff.element.classList.remove('changed');
    setDrunk(drunkenness);
  });
  const kinds = BEERS.map(({ name, color }, i) => [i, name, color] as const);
  const beers = swatchRow<number>('Beer', [[-1, 'No beer', 0x0b0e17], ...kinds], (kind) => {
    beer = kind;
    instruct();
  });
  beers.show(beer);
  find('#hands').append(staff.element, beers.element);

  const drunk = find<HTMLInputElement>('#drunk');
  const stages = STAGES.map(({ name }, i) => {
    const button = Object.assign(document.createElement('button'), { textContent: name });
    button.addEventListener('click', () => {
      if (isLineUp) setLineUp(false);
      isDrinking = false;
      setDrunk(i / (STAGES.length - 1));
    });
    find('#stages').append(button);
    return button;
  });
  function setDrunk(value: number) {
    drunkenness = THREE.MathUtils.clamp(value, 0, 1);
    drunk.value = String(drunkenness);
    const stage = stageAt(drunkenness);
    stages.forEach((button, i) => button.classList.toggle('now', STAGES[i] === stage && !isLineUp));
    staff.show(cans ?? Math.round(drunkenness * BEERS_TO_THE_FLOOR));
    showFace();
  }
  drunk.addEventListener('input', () => {
    isDrinking = false;
    setDrunk(drunk.valueAsNumber);
  });

  const press = (id: string, isOn: boolean) => (find(id).ariaPressed = String(isOn));
  const toggle = (id: string, change: (isOn: boolean) => void) => {
    find(id).addEventListener('click', () => {
      const isOn = find(id).ariaPressed !== 'true';
      press(id, isOn);
      change(isOn);
      instruct();
    });
  };
  function setLineUp(isOn: boolean) {
    isLineUp = isOn;
    press('#all', isOn);
    drunk.disabled = isOn;
    log.visible = isOn ? false : find('#carry').ariaPressed === 'true';
    gather();
    setDrunk(drunkenness);
    view(isOn ? LINE_UP : VIEWS[1]);
  }
  toggle('#all', setLineUp);
  toggle('#light', setNight);
  toggle('#talk', (isOn) => (isTalking = isOn));
  toggle('#sip', (isOn) => (isSipping = isOn));
  toggle('#carry', (isOn) => {
    if (isLineUp) setLineUp(false);
    log.visible = isOn;
  });
  toggle('#spin', (isOn) => {
    isSpinning = isOn;
    if (!isOn) for (const person of people) person.rotation.y = 0;
  });
  toggle('#walk', (isOn) => {
    speed = isOn ? WALK_SPEED : 0;
    press('#run', false);
  });
  toggle('#run', (isOn) => {
    speed = isOn ? RUN_SPEED : 0;
    press('#walk', false);
  });
  find('#hic').addEventListener('click', () => people.forEach((person) => person.hic()));
  find('#drink').addEventListener('click', () => {
    if (isLineUp) setLineUp(false);
    setDrunk(0);
    isDrinking = true;
  });
  window.addEventListener('keydown', ({ key, metaKey, ctrlKey }) => {
    if (metaKey || ctrlKey || document.activeElement === nameBox) return;
    if (key in VIEWS && !isLineUp) view(VIEWS[key]);
    if (key.toLowerCase() === 'h') for (const id of ['#looks', '#mood', '#help']) find(id).classList.toggle('hidden');
  });
  setDrunk(0);

  const clock = new THREE.Timer();
  const place = new THREE.Vector3();
  await renderer.setAnimationLoop((now: number) => {
    clock.update(now);
    const delta = Math.min(clock.getDelta(), 0.1);
    const time = clock.getElapsed();
    // At most once a frame, however fast the slider goes.
    if (isStale) gather();
    if (isDrinking) {
      setDrunk(drunkenness + delta / DRINK_SECONDS);
      isDrinking = drunkenness < 1;
    }
    for (const [i, person] of people.entries()) {
      if (isSpinning) person.rotation.y += delta * 0.8;
      person.velocity.set(Math.sin(person.rotation.y), 0, Math.cos(person.rotation.y)).multiplyScalar(speed);
      person.lookAtPoint.copy(camera.position);
      person.voice = isTalking ? babble(time + i * 3.7, person.drunkenness) : 0;
      person.updateMatrixWorld();
      person.update(delta);
      if (!isLineUp) continue;
      place.set(person.position.x, -0.12, 0.3).project(camera);
      labels[i].style.left = `${(place.x * 0.5 + 0.5) * window.innerWidth}px`;
      labels[i].style.top = `${(0.5 - place.y * 0.5) * window.innerHeight}px`;
    }
    const { name, quote } = stageAt(drunkenness);
    setText(find('#speed'), isLineUp ? 'From sober to finished' : `${Math.round(drunkenness * 100)}% · ${name}\n${quote}`);
    render(time);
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

import { DISTANT_CARS } from '../distant-cars';
import { find } from '../dom';
import { settings } from '../settings';
import { CARS, driveBy, type DriveBy } from './cars';
import { between, pickByShare } from './random';
import { makeSound } from './recipes';
import { loadRecordings, loopOf } from './recordings';
import { loudness, NIGHT_VOLUME } from './sounds';
import { Speaker } from './speaker';

/*
 * For trying out the cars in the distance, at /distant-cars.html on the dev server. Not published.
 * The sliders change `DISTANT_CARS` itself, which the game's own code then follows.
 */

const MAX_LOG = 6;
/** How loud the engines are up close, next to everything else. */
const CLOSE_UP_VOLUME = 0.5;

const exact = find<HTMLInputElement>('#exact');
const volume = find<HTMLInputElement>('#volume');
const night = find<HTMLInputElement>('#night');
const map = find('#map');
const range = find('#range');

/* Playing */

interface Passing extends DriveBy {
  dot: HTMLElement;
  start: number;
  seconds: number;
}

let speaker: Speaker | undefined;
let crickets: ReturnType<Speaker['loop']> | undefined;
let stops: (() => void)[] = [];
let onTheRoad: Passing[] = [];
/** Goes up with every click, so that a slow file doesn't play over a newer one. */
let turn = 0;
const engines = new Map<string, Promise<AudioBuffer>>();

/** Has to come from a click. */
function turnOn() {
  if (speaker) return speaker;
  const made = new Speaker(makeSound('clearing')[0], makeSound('valley')[0]);
  speaker = made;
  void loadRecordings().then(({ night: [sound] = [] }) => {
    if (sound) crickets = made.loop(sound, undefined, loopOf(sound));
    applyVolumes();
  });
  applyVolumes();
  return made;
}

function applyVolumes() {
  speaker?.setVolume(loudness(volume.valueAsNumber));
  crickets?.set(night.checked ? NIGHT_VOLUME : 0, 1);
}

function stop() {
  turn++;
  stops.forEach((stop) => stop());
  stops = [];
  onTheRoad.forEach(({ dot }) => dot.remove());
  onTheRoad = [];
}

async function play(cars: DriveBy[]) {
  const speaker = turnOn();
  stop();
  const mine = turn;
  const sounds = await Promise.all(
    cars.map(({ car: { drive } }) => {
      if (!engines.has(drive)) engines.set(drive, speaker.load(drive));
      return engines.get(drive)!;
    }),
  );
  if (mine !== turn) return;
  cars.forEach(({ car, options }, i) => {
    const stop = speaker.playFar(sounds[i], options);
    if (stop) stops.push(stop);
    const dot = document.createElement('span');
    dot.textContent = i ? '🚙' : '🚗';
    dot.title = car.name;
    map.append(dot);
    const start = performance.now() / 1000 + (options.delay ?? 0);
    onTheRoad.push({ car, options, dot, start, seconds: sounds[i].duration / (options.rate ?? 1) });
  });
  log(cars);
}

function playCloseUp(drive: string) {
  turnOn();
  stop();
  const engine = new Audio(drive);
  engine.volume = loudness(volume.valueAsNumber) * CLOSE_UP_VOLUME;
  engine.play().catch(() => {}); // Stopped before it could start.
  stops.push(() => engine.pause());
}

function log(cars: DriveBy[]) {
  const { distance, volume } = cars[0].options;
  const line = document.createElement('li');
  const names = cars.map(({ car }) => car.name).join(', chased by ');
  line.textContent = `${names}: distance ${distance.toFixed(2)}, loudness ${volume.toFixed(2)}`;
  find('#log').prepend(line);
  while (find('#log').children.length > MAX_LOG) find('#log').lastChild!.remove();
}

/* One row of buttons per car */

const [nearest, furthest] = [() => DISTANT_CARS.distance[0], () => DISTANT_CARS.distance[1]];
const PLACES: [label: string, distance: () => number | undefined][] = [
  ['Nearest', nearest],
  ['Furthest', furthest],
  ['Random', () => undefined],
  ['Exactly', () => exact.valueAsNumber],
];
const exactButtons: HTMLButtonElement[] = [];

function addButton(label: string, onClick: () => void) {
  const button = document.createElement('button');
  button.textContent = label;
  button.addEventListener('click', onClick);
  find('#cars').append(button);
  return button;
}

function addRow(name: string, chooseCar: () => (typeof CARS)[number], isRace: boolean) {
  const title = document.createElement('b');
  title.textContent = name;
  find('#cars').append(title);
  for (const [label, distance] of PLACES) {
    const button = addButton(label, () => void play(driveBy({ car: chooseCar(), distance: distance(), isRace })));
    if (label === 'Exactly') exactButtons.push(button);
  }
}

for (const car of CARS) {
  addRow(car.name, () => car, false);
  addButton('Close up', () => playCloseUp(car.drive)).className = 'quiet';
}
addRow('Any of them', () => pickByShare(CARS), false);
find('#cars').append(document.createElement('i'));
addRow('A race', () => pickByShare(CARS), true);

/* Settings */

type Values = typeof DISTANT_CARS;
type RangeKey = { [K in keyof Values]: Values[K] extends number ? never : K }[keyof Values];
type NumberKey = Exclude<keyof Values, RangeKey>;

const asSaved = structuredClone(DISTANT_CARS);
const showAll: (() => void)[] = [];

function addSlider(label: string, max: number, step: number, get: () => number, set: (value: number) => void) {
  const row = document.createElement('label');
  row.className = 'setting';
  const slider = document.createElement('input');
  Object.assign(slider, { type: 'range', min: 0, max, step });
  const output = document.createElement('output');
  row.append(label, slider, output);
  find('#settings').append(row);
  slider.addEventListener('input', () => {
    set(slider.valueAsNumber);
    show();
  });
  showAll.push(() => {
    slider.value = String(get());
    output.textContent = String(get());
  });
}

function addNumber(key: NumberKey, label: string, max: number, step: number) {
  addSlider(label, max, step, () => DISTANT_CARS[key], (value) => (DISTANT_CARS[key] = value));
}

/** Two sliders that push each other along, so the least never passes the most. */
function addRange(key: RangeKey, least: string, most: string, max: number, step: number) {
  const values = () => DISTANT_CARS[key];
  addSlider(least, max, step, () => values()[0], (value) => (DISTANT_CARS[key] = [value, Math.max(value, values()[1])]));
  addSlider(most, max, step, () => values()[1], (value) => (DISTANT_CARS[key] = [Math.min(value, values()[0]), value]));
}

addRange('distance', 'Nearest', 'Furthest', 1, 0.01);
addNumber('loudness', 'Loudness', 4, 0.05);
addNumber('raceChance', 'Chance of a race', 1, 0.05);
addRange('raceGap', 'Race: closest behind (s)', 'Race: furthest behind (s)', 10, 0.1);
addRange('first', 'First car: earliest (s)', 'First car: latest (s)', 300, 1);
addRange('between', 'Next car: earliest (s)', 'Next car: latest (s)', 600, 1);

function show() {
  showAll.forEach((showOne) => showOne());
  const [near, far] = DISTANT_CARS.distance;
  range.style.width = range.style.height = `${far * 100}%`;
  range.style.borderWidth = `${((far - near) / 2) * map.clientWidth}px`;
  exactButtons.forEach((button) => (button.textContent = `At ${exact.valueAsNumber.toFixed(2)}`));
}

find('#copy').addEventListener('click', async () => {
  const lines = Object.entries(DISTANT_CARS).map(([key, value]) =>
    Array.isArray(value) ? `  ${key}: [${value.join(', ')}] as Range,` : `  ${key}: ${value},`,
  );
  await navigator.clipboard.writeText(`export const DISTANT_CARS = {\n${lines.join('\n')}\n};\n`);
  find('#copy').textContent = 'Copied!';
  setTimeout(() => (find('#copy').textContent = 'Copy for distant-cars.ts'), 1500);
});
find('#reset').addEventListener('click', () => {
  Object.assign(DISTANT_CARS, structuredClone(asSaved));
  show();
});

/* A whole evening */

/** When the next car comes, in seconds, if anybody is waiting for one. */
let nextAt: number | undefined;

find('#evening').addEventListener('click', () => {
  turnOn();
  const isStarting = nextAt === undefined;
  if (!isStarting) stop();
  nextAt = isStarting ? performance.now() / 1000 + between(...DISTANT_CARS.first) : undefined;
  find('#evening').textContent = isStarting ? 'Go to bed' : 'Start the evening';
  find<HTMLButtonElement>('#skip').disabled = !isStarting;
  find('#wait').textContent = '';
});
find('#skip').addEventListener('click', () => (nextAt = 0));

function update() {
  requestAnimationFrame(update);
  const now = performance.now() / 1000;
  if (nextAt !== undefined) {
    if (now >= nextAt) {
      nextAt = now + between(...DISTANT_CARS.between);
      void play(driveBy());
    }
    find('#wait').textContent = `Next car in ${Math.ceil(nextAt - now)} s`;
  }
  onTheRoad = onTheRoad.filter(({ dot, options, start, seconds }) => {
    const progress = (now - start) / seconds;
    if (progress > 1) dot.remove();
    dot.hidden = progress < 0;
    const angle = options.direction + (options.passing ?? 0) * (progress - 0.5);
    dot.style.left = `${50 + 50 * options.distance * Math.sin(angle)}%`;
    dot.style.top = `${50 - 50 * options.distance * Math.cos(angle)}%`;
    return progress <= 1;
  });
}

exact.valueAsNumber = (nearest() + furthest()) / 2;
volume.valueAsNumber = settings.values.volume;
exact.addEventListener('input', show);
volume.addEventListener('input', applyVolumes);
night.addEventListener('input', applyVolumes);
find('#stop').addEventListener('click', stop);
window.addEventListener('resize', show);
show();
update();

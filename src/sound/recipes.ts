/*
 * Every sound here is made from scratch: noise, sine waves and arithmetic. No
 * recordings, so there is nothing to license. Hear them all at `/sounds.html`.
 */
export const RATE = 44100;
const TAU = Math.PI * 2;

type Samples = Float32Array<ArrayBuffer>;

const silence = (seconds: number): Samples => new Float32Array(Math.ceil(seconds * RATE));
const noise = () => Math.random() * 2 - 1;
const between = (low: number, high: number) => low + Math.random() * (high - low);

/** Fades out by itself, reaching about a third after `seconds`. */
const decay = (t: number, seconds: number) => (t < 0 ? 0 : Math.exp(-t / seconds));

/** Adds something to part of a sound. `make` gets the time since `start`, in seconds. */
function add(out: Samples, start: number, seconds: number, make: (t: number) => number) {
  const first = Math.max(0, Math.round(start * RATE));
  const last = Math.min(out.length, first + Math.round(seconds * RATE));
  for (let i = first; i < last; i++) out[i] += make((i - first) / RATE);
}

/** Noise with only the pitches around `pitch` left. A higher `focus` whistles more. */
function band(pitch: number | ((t: number) => number), focus: number) {
  let low = 0;
  let mid = 0;
  return (t: number) => {
    const f = 2 * Math.sin((Math.PI * Math.min(typeof pitch === 'number' ? pitch : pitch(t), RATE / 7)) / RATE);
    const high = noise() - low - mid / focus;
    mid += f * high;
    low += f * mid;
    return mid / Math.sqrt(focus);
  };
}

/** Noise with the high pitches taken off, more so than `band`. */
function rumble(pitch: number) {
  const keep = Math.exp((-TAU * pitch) / RATE);
  let a = 0;
  let b = 0;
  const gain = Math.sqrt(RATE / pitch) * 0.4;
  return () => {
    a += (1 - keep) * (noise() - a);
    b += (1 - keep) * (a - b);
    return b * gain;
  };
}

/** Something solid being struck: each part rings at its own pitch and dies away. */
function strike(out: Samples, start: number, parts: [pitch: number, volume: number, seconds: number][]) {
  for (const [pitch, volume, seconds] of parts) {
    const phase = between(0, 0.6);
    add(out, start, seconds * 7, (t) => volume * decay(t, seconds) * Math.sin(TAU * pitch * t + phase));
  }
}

/** Sets the loudest point, and takes the click off both ends. */
function finish(out: Samples, loudest: number) {
  let peak = 0;
  for (const sample of out) peak = Math.max(peak, Math.abs(sample));
  const [rise, fall] = [0.001 * RATE, 0.01 * RATE];
  for (let i = 0; i < out.length; i++) {
    out[i] *= (loudest / peak) * Math.min(1, i / rise, (out.length - 1 - i) / fall);
  }
  return toBuffer(out);
}

function toBuffer(...channels: Samples[]) {
  const buffer = new AudioBuffer({
    length: channels[0].length, sampleRate: RATE, numberOfChannels: channels.length,
  });
  channels.forEach((channel, i) => buffer.copyToChannel(channel, i));
  return buffer;
}

/** Two dry logs meeting. */
function knock() {
  const out = silence(0.45);
  const pitch = between(210, 290);
  strike(out, 0, [
    [pitch, 1, 0.045],
    [pitch * between(2.3, 2.7), 0.6, 0.028],
    [pitch * between(4.4, 5.2), 0.35, 0.015],
    [pitch * between(7.5, 8.6), 0.16, 0.008],
  ]);
  const tick = band(2600, 1.2);
  add(out, 0, 0.03, (t) => 0.7 * tick(t) * decay(t, 0.004));
  const body = rumble(300);
  add(out, 0, 0.2, (t) => 0.35 * body() * decay(t, 0.03));
  return finish(out, 0.9);
}

/** A log landing on dirt. */
function thud() {
  const out = silence(0.45);
  add(out, 0, 0.4, (t) => Math.sin(TAU * (62 * t + 3.2 * (1 - decay(t, 0.03)))) * decay(t, 0.07));
  const dirt = rumble(420);
  add(out, 0, 0.3, (t) => 0.7 * dirt() * decay(t, 0.035));
  return finish(out, 0.9);
}

/** A boot on dry ground: heel, then toe, with some grit in between. */
function footstep() {
  const out = silence(0.3);
  const toe = between(0.07, 0.1);
  for (const [start, volume] of [[0, 1], [toe, 0.55]]) {
    const sole = rumble(between(230, 330));
    add(out, start, 0.15, (t) => volume * sole() * decay(t, 0.022) * Math.min(1, t / 0.004));
  }
  for (let i = 0; i < 16; i++) {
    const grit = band(between(1800, 5200), 2);
    const volume = between(0.04, 0.2);
    add(out, between(0, toe + 0.08), 0.02, (t) => volume * grit(t) * decay(t, between(0.002, 0.004)));
  }
  return finish(out, 0.8);
}

/** Bark scraping, as a log leaves the pile. */
function scrape() {
  const out = silence(0.3);
  const bark = band((t) => 900 + 1400 * t, 1.5);
  let grip = 0;
  add(out, 0, 0.28, (t) => {
    // Catches and slips instead of sliding evenly.
    if (Math.random() < 0.004) grip = between(0.3, 1);
    grip *= 0.9992;
    return bark(t) * grip * Math.sin((Math.PI * t) / 0.28);
  });
  strike(out, 0.01, [[240, 0.25, 0.03], [610, 0.12, 0.02]]);
  return finish(out, 0.6);
}

/** The catch, then the foam lid squeaking off a big hollow box. */
function coolerOpening() {
  const out = silence(0.8);
  for (const start of [0, 0.05]) {
    strike(out, start, [[1900, 0.5, 0.006], [3300, 0.3, 0.004], [420, 0.4, 0.015]]);
  }
  strike(out, 0.09, [[96, 0.9, 0.08], [205, 0.4, 0.05]]);
  let turn = 0;
  add(out, 0.12, 0.3, (t) => {
    turn += (TAU * (680 + 900 * t + 60 * Math.sin(TAU * 31 * t))) / RATE;
    return 0.16 * Math.sin(turn + 1.4 * Math.sin(turn)) * Math.sin((Math.PI * t) / 0.3) ** 2;
  });
  const air = rumble(500);
  add(out, 0.1, 0.5, (t) => 0.25 * air() * decay(t, 0.12));
  return finish(out, 0.8);
}

function coolerClosing() {
  const out = silence(0.7);
  strike(out, 0, [[84, 1, 0.09], [168, 0.6, 0.06], [390, 0.25, 0.03]]);
  strike(out, 0.035, [[1750, 0.25, 0.006], [3100, 0.15, 0.004]]);
  const air = rumble(320);
  add(out, 0, 0.4, (t) => 0.6 * air() * decay(t, 0.05));
  return finish(out, 0.9);
}

/** The best sound in the world: the crack, the pssht and the fizz. */
function canOpening() {
  const out = silence(2.2);
  strike(out, 0, [[2350, 0.5, 0.008], [4100, 0.35, 0.006], [620, 0.5, 0.012]]);
  // The tab bending back.
  strike(out, 0.075, [[1500, 0.8, 0.014], [2900, 0.5, 0.01], [5300, 0.3, 0.007], [340, 0.7, 0.02]]);
  const gas = band((t) => 6200 - 2400 * Math.min(1, t * 3), 0.9);
  add(out, 0.075, 0.9, (t) => 1.1 * gas(t) * decay(t, 0.16) * Math.min(1, t / 0.004));
  for (let i = 0; i < 520; i++) {
    const start = 0.15 + 1.9 * Math.random() ** 1.6;
    const pitch = between(3500, 9500);
    const volume = between(0.01, 0.075) * (1 - start / 2.2);
    add(out, start, 0.006, (t) => volume * Math.sin(TAU * pitch * t) * decay(t, 0.0011));
  }
  return finish(out, 0.85);
}

/** An empty tallboy bouncing: thin and hollow. */
function emptyCan() {
  const out = silence(0.5);
  const size = between(0.88, 1.15);
  let start = 0;
  let volume = 1;
  for (let i = 0; i < 4; i++) {
    strike(out, start, [
      [830 * size, 0.5 * volume, 0.03],
      [1960 * size, 0.7 * volume, 0.04],
      [3270 * size, 0.5 * volume, 0.028],
      [5480 * size, 0.3 * volume, 0.016],
    ]);
    start += between(0.05, 0.13) * volume;
    volume *= between(0.4, 0.65);
  }
  return finish(out, 0.7);
}

/** One note on a wooden xylophone, made from firewood in spirit. */
function woodNote() {
  const out = silence(0.9);
  const pitch = 523.25;
  strike(out, 0, [[pitch, 1, 0.13], [pitch * 3.93, 0.3, 0.03], [pitch * 9.2, 0.1, 0.01], [pitch / 2, 0.2, 0.05]]);
  const mallet = rumble(900);
  add(out, 0, 0.05, (t) => 0.3 * mallet() * decay(t, 0.006));
  return finish(out, 0.8);
}

/** The points reaching the scoreboard, like an old cash register. */
function register() {
  const out = silence(1.1);
  strike(out, 0, [[2093, 0.6, 0.2], [2637, 0.5, 0.22], [5274, 0.2, 0.08], [7900, 0.1, 0.04]]);
  strike(out, 0.07, [[2637, 0.4, 0.2], [3136, 0.4, 0.24]]);
  return finish(out, 0.6);
}

/** Notes on a slide trombone. Each one is its pitch and length; the last can slide down. */
function trombone(notes: [pitch: number, seconds: number][], slide = 0) {
  const gap = 0.05;
  const out = silence(notes.reduce((sum, [, seconds]) => sum + seconds + gap, 0.15));
  let start = 0;
  notes.forEach(([pitch, seconds], i) => {
    const isLast = i === notes.length - 1;
    let turn = 0;
    add(out, start, seconds, (t) => {
      const wobble = isLast ? 0.022 * Math.sin(TAU * 5.2 * t) * Math.min(1, t * 2) : 0;
      // Scoops up into the note, as brass players do when they're drunk.
      const bend = 1 - 0.06 * decay(t, 0.03) + wobble - (isLast ? slide * (t / seconds) ** 2 : 0);
      turn += (TAU * pitch * bend) / RATE;
      const loud = Math.min(1, t / 0.035, (seconds - t) / 0.07);
      // "Wah": the mute opens and lets the higher parts out.
      const open = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t / Math.min(seconds, 0.5)));
      let sample = 0;
      for (let k = 1; k <= 14; k++) sample += (Math.sin(turn * k) / k) * Math.exp((-k * 0.32) / (0.3 + open));
      return sample * loud;
    });
    start += seconds + gap;
  });
  return finish(out, 0.7);
}

/** Somebody hitting a cowbell with a spoon, as time runs out. */
function cowbell() {
  const out = silence(0.6);
  strike(out, 0, [
    [587, 1, 0.055],
    [845, 0.9, 0.07],
    [1690, 0.3, 0.03],
    [2430, 0.3, 0.02],
    [3910, 0.18, 0.012],
  ]);
  const spoon = band(3200, 1.2);
  add(out, 0, 0.02, (t) => 0.6 * spoon(t) * decay(t, 0.003));
  return finish(out, 0.9);
}

/** B♭ A A♭ G: the sound of failure. */
const sadTrombone = () => trombone([[233.1, 0.34], [220, 0.34], [207.7, 0.34], [196, 1.25]], 0.13);
const fanfare = () => trombone([[233.1, 0.13], [293.7, 0.13], [349.2, 0.13], [466.2, 0.26], [349.2, 0.13], [466.2, 0.9]]);

/** The whole tower giving up at once. The logs add their own knocks. */
function collapse() {
  const out = silence(1.8);
  const earth = rumble(110);
  add(out, 0, 1.8, (t) => earth() * decay(t, 0.4) * Math.min(1, t / 0.02));
  const ash = band(1400, 0.8);
  add(out, 0.05, 1.7, (t) => 0.22 * ash(t) * decay(t, 0.35) * Math.min(1, t / 0.1));
  return finish(out, 0.9);
}

/** A pocket of sap bursting. */
function firePop() {
  const out = silence(0.12);
  const snap = band(between(1100, 3800), 1.4);
  add(out, 0, 0.1, (t) => snap(t) * decay(t, between(0.003, 0.009)));
  strike(out, 0, [[between(320, 900), 0.5, 0.006]]);
  return finish(out, 0.9);
}

/** Eight seconds of steady fire that join up with themselves. */
function fire() {
  const [seconds, overlap] = [8, 1];
  const long = silence(seconds + overlap);
  const roar = rumble(130);
  const hiss = band(2300, 0.7);
  const breath = rumble(1.6);
  add(long, 0, seconds + overlap, (t) => {
    const swell = Math.min(1.8, Math.max(0.35, 1 + 0.5 * breath()));
    return 0.5 * roar() * swell + 0.045 * hiss(t) * swell;
  });
  for (let i = 0; i < 190; i++) {
    const crackle = band(between(1400, 5500), 1.8);
    const volume = 0.08 + 0.8 * Math.random() ** 5;
    const length = between(0.001, 0.005);
    add(long, between(0, seconds + overlap), 0.04, (t) => volume * crackle(t) * decay(t, length));
  }
  const out = long.slice(0, seconds * RATE);
  const blend = overlap * RATE;
  for (let i = 0; i < blend; i++) {
    const share = i / blend;
    out[i] = long[i] * Math.sqrt(share) + long[out.length + i] * Math.sqrt(1 - share);
  }
  let peak = 0;
  for (const sample of out) peak = Math.max(peak, Math.abs(sample));
  return toBuffer(out.map((sample) => (sample * 0.8) / peak));
}

/** How the clearing echoes: a slap off the cabin, then the trees, all a bit dull. */
function clearing() {
  const ear = () => {
    const out = silence(1.3);
    const trees = rumble(1500);
    add(out, 0.02, 1.28, (t) => 0.5 * trees() * decay(t, 0.22) * Math.min(1, t / 0.03));
    for (let i = 0; i < 9; i++) {
      const slap = rumble(2200);
      const start = between(0.018, 0.2);
      add(out, start, 0.02, (t) => 0.9 * slap() * decay(t, 0.002) * decay(start, 0.12));
    }
    return out;
  };
  return toBuffer(ear(), ear());
}

/** How the hills echo: slow to build up, long to fade, and with a few late slaps. */
function valley() {
  const slaps = [0.31, 0.58, 0.93, 1.4].map((start) => start * between(0.92, 1.08));
  const ear = () => {
    const out = silence(4);
    const hills = rumble(900);
    add(out, 0.04, 3.96, (t) => 0.4 * hills() * decay(t, 0.8) * Math.min(1, t / 0.25));
    for (const start of slaps) {
      const slap = rumble(1100);
      add(out, start + between(0, 0.012), 0.25, (t) => 1.3 * slap() * decay(t, 0.03) * decay(start, 0.7));
    }
    return out;
  };
  return toBuffer(ear(), ear());
}

/** One swallow: the throat closing, then the beer going down. */
function gulp() {
  const out = silence(0.32);
  let turn = 0;
  const pitch = between(150, 185);
  add(out, 0, 0.09, (t) => {
    turn += (TAU * (pitch + 2600 * t)) / RATE;
    return 0.9 * Math.sin(turn) * Math.sin((Math.PI * t) / 0.09);
  });
  let fall = 0;
  add(out, 0.12, 0.15, (t) => {
    fall += (TAU * (pitch * 1.7 - 700 * t)) / RATE;
    return 0.6 * Math.sin(fall) * Math.sin((Math.PI * t) / 0.15);
  });
  const wet = rumble(700);
  add(out, 0, 0.28, (t) => 0.3 * wet() * Math.sin((Math.PI * t) / 0.28));
  return finish(out, 0.7);
}

/** Loose flaps of throat, each letting out a puff that rings in the mouth. */
function burp() {
  const seconds = between(0.7, 1.3);
  const out = silence(seconds + 0.15);
  let start = 0;
  while (start < seconds) {
    const progress = start / seconds;
    const volume = Math.min(1, start / 0.05) * (1 - progress) ** 0.6 * between(0.7, 1);
    // The mouth opens, then closes a little.
    const open = Math.sin(Math.PI * Math.min(1, 0.2 + progress));
    strike(out, start, [
      [330 + 260 * open, volume, 0.007],
      [820 + 350 * open, volume * 0.5, 0.004],
      [2300, volume * 0.14, 0.002],
      [110, volume * 0.5, 0.01],
    ]);
    start += between(0.011, 0.015) * (1 + 0.7 * progress ** 2);
  }
  return finish(out, 0.8);
}

/** Duct tape torn off the roll, in many tiny jerks. */
function tape() {
  const out = silence(0.55);
  let start = 0;
  while (start < 0.42) {
    const glue = band(1500 + 3200 * (start / 0.42), 1.2);
    const volume = between(0.4, 1) * (0.5 + start);
    add(out, start, 0.02, (t) => volume * glue(t) * decay(t, 0.0035));
    start += between(0.003, 0.0075);
  }
  // The end tearing, and a slap to make it stick.
  const rip = band(4200, 0.8);
  add(out, 0.42, 0.06, (t) => 1.3 * rip(t) * decay(t, 0.012));
  strike(out, 0.49, [[230, 0.5, 0.012], [1350, 0.25, 0.008]]);
  return finish(out, 0.7);
}

/** How to make each sound, and in how many versions, so that it doesn't repeat itself exactly. */
const RECIPES = {
  knock: [5, knock],
  thud: [3, thud],
  footstep: [6, footstep],
  scrape: [3, scrape],
  coolerOpening: [1, coolerOpening],
  coolerClosing: [1, coolerClosing],
  canOpening: [1, canOpening],
  gulp: [5, gulp],
  burp: [4, burp],
  tape: [3, tape],
  emptyCan: [5, emptyCan],
  woodNote: [1, woodNote],
  register: [1, register],
  cowbell: [3, cowbell],
  sadTrombone: [1, sadTrombone],
  fanfare: [1, fanfare],
  collapse: [1, collapse],
  firePop: [6, firePop],
  fire: [1, fire],
  clearing: [1, clearing],
  valley: [1, valley],
} as const;

export type SoundName = keyof typeof RECIPES;
export const SOUND_NAMES = Object.keys(RECIPES) as SoundName[];

const made = new Map<SoundName, AudioBuffer[]>();

/** All versions of a sound. The first call makes them, which can take a while. */
export function makeSound(name: SoundName) {
  let versions = made.get(name);
  if (!versions) {
    const [count, make] = RECIPES[name];
    versions = Array.from({ length: count }, make);
    made.set(name, versions);
  }
  return versions;
}

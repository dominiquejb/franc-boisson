import * as THREE from 'three/webgpu';
import type { Game } from '../wasm/game';
import type { Controls } from '../controls';
import type { Cooler } from '../scene/cooler';
import { find, isTyping, setText } from '../dom';
import { Phase } from '../hud';
import { settings, type SoundGroup } from '../settings';
import { CARS, carVolume, PASSING, RACE, ROAD } from './cars';
import { FriendSounds } from './friends';
import { HIT_SIZE, soundOf } from './hits';
import { ANIMALS, type Animal } from './nature';
import { makeSound, SOUND_NAMES } from './recipes';
import { loadRecordings, loopOf, type RecordedName, type Takes } from './recordings';
import { Speaker, type PlayOptions } from './speaker';

const VOLUME_STEP = 0.1;
const NOTICE_SECONDS = 1.5;
/** How long sound carries on after changing a volume, when the game is paused. */
const PREVIEW_MS = 4000;

/** The other two are only echoes. */
export type PlayedName = Exclude<RecordedName, 'clearing' | 'valley'>;

const GROUPS: Record<PlayedName, SoundGroup> = {
  fire: 'fire',
  firePop: 'fire',
  night: 'night',
  footstep: 'steps',
  walking: 'steps',
  running: 'steps',
  knock: 'logs',
  thud: 'logs',
  scrape: 'logs',
  collapse: 'logs',
  coolerOpening: 'cooler',
  coolerClosing: 'cooler',
  canOpening: 'cooler',
  gulp: 'cooler',
  burp: 'cooler',
  tape: 'cooler',
  emptyCan: 'points',
  woodNote: 'points',
  register: 'points',
  fanfare: 'points',
  sadTrombone: 'points',
  cowbell: 'countdown',
};

/** Ears hear in multiples, so an even slide needs a curve. */
const loudness = (level: number) => level ** 2;

/** Metres between footsteps. */
const STRIDE = { walk: 0.72, run: 1.15 };
const WALKING_SPEED = 3.2;
const NIGHT_VOLUME = 0.3;
const FIRE_AT = new THREE.Vector3(0, 0.35, 0);
/** Sudden jumps in the fire's flare that throw sparks. */
const SPARK_THRESHOLD = 0.15;
/** Semitones above the first note, for as many as a score is worth. */
const TUNE = [0, 4, 7, 12, 16, 19, 24, 28];

/** Seconds of peace between animals. */
const QUIET = { first: [10, 20], between: [30, 90], answer: [3.5, 7] } as const;
/** The same between cars. They have to stop for gas sometimes. */
const NO_CARS = { first: [40, 80], between: [100, 240] } as const;

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const between = THREE.MathUtils.randFloat;

/** The ones with a bigger share come up more often. */
function pickByShare<T extends { share: number }>(list: T[]) {
  let left = Math.random() * list.reduce((sum, { share }) => sum + share, 0);
  return list.find(({ share }) => (left -= share) < 0) ?? list[0];
}

/** What played lately, for checking on the dev server without ears. */
const HEARD: object[] = [];
const MAX_HEARD = 2000;
if (import.meta.env.DEV) Object.assign(window, { heard: HEARD });

/** Decides what is heard, and when. Silent until `start`. */
export class Sounds {
  private recorded: Takes = {};
  private readonly loading = loadRecordings().then((recorded) => {
    this.recorded = recorded;
    void this.prepare();
  });
  private readonly notice = find('#volume');
  /** The others around the fire. */
  readonly friends = new FriendSounds((name, options) => this.play(name, options, true));
  private readonly at = new THREE.Vector3();
  private readonly lastPlace = new THREE.Vector3();
  private speaker?: Speaker;
  private fire?: ReturnType<Speaker['loop']>;
  private night?: ReturnType<Speaker['loop']>;
  /** Volume and speed of the fire, before the player's settings. */
  private fireSound: [volume: number, rate: number] = [1.9, 1];
  private previewTimer = 0;
  private stopPreview?: () => void;
  private readonly calls = new Map<string, AudioBuffer>();
  /** Seconds until something calls out there, and what, if that's settled already. */
  private quietLeft = between(...QUIET.first);
  private next?: { animal: Animal; direction: number };
  /** Seconds until someone finds an empty backroad. */
  private noCarsLeft = between(...NO_CARS.first);
  private noticeLeft = 0;
  private walked = 0;
  private foot = 1;
  private wasFlying = false;
  private wasOpen = false;
  private wasHeld = false;
  private wasSitting = false;
  private isActive = false;
  private lastPhase: number = Phase.Grace;
  private lastFlare = 0;

  constructor(private readonly game: Game) {
    window.addEventListener('keydown', this.onKeyDown);
    settings.onChange(() => this.applyVolumes());
  }

  /** Has to come from a click or key press. */
  start() {
    this.turnOn();
    this.endPreview();
    this.isActive = true;
    this.speaker?.setPaused(false);
    this.lastPlace.set(this.game.player_x(), 0, this.game.player_z());
    // Every good evening starts like this.
    this.play('canOpening', { volume: 1.6 });
  }

  /**
   * Plays an example of one kind of sound, or a bit of everything, along with the fire and
   * the crickets to compare it with. Has to come from a click or key press.
   */
  preview(group?: SoundGroup) {
    this.turnOn();
    const { speaker } = this;
    if (!speaker) return;
    this.endPreview();
    speaker.setPaused(false);
    void this.loading.then(() => this.playExample(speaker, group));
    this.previewTimer = window.setTimeout(() => {
      this.endPreview();
      speaker.setPaused(!this.isActive);
    }, PREVIEW_MS);
  }

  private endPreview() {
    clearTimeout(this.previewTimer);
    this.stopPreview?.();
    this.stopPreview = undefined;
  }

  private playExample(speaker: Speaker, group?: SoundGroup) {
    switch (group) {
      case 'fire':
        for (let i = 0; i < 5; i++) this.pop(between(0.3, 0.8), i * 0.4 * Math.random());
        break;
      case 'animals': {
        const { calls, distance, volume } = pickByShare(ANIMALS);
        const call = this.calls.get(pick(calls));
        if (!call) break;
        const direction = between(0, Math.PI * 2);
        this.stopPreview = speaker.playFar(call, { direction, distance, volume: volume * this.level('animals') });
        break;
      }
      case 'cars':
        this.stopPreview = this.driveBy(speaker, pickByShare(CARS).drive, between(0, Math.PI * 2));
        break;
      case 'steps':
        for (let i = 0; i < 5; i++) this.play('walking', { volume: 0.28, pan: i % 2 ? 0.12 : -0.12, delay: i * 0.45 });
        break;
      case 'cooler':
        this.play('coolerOpening', { volume: 0.4 });
        this.play('canOpening', { volume: 1.6, delay: 0.9 });
        break;
      case 'points':
        for (let i = 0; i < 5; i++) this.play('woodNote', { volume: 0.4, rate: 2 ** (TUNE[i] / 12), delay: i * 0.075 });
        for (let i = 0; i < 6; i++) this.play('emptyCan', { volume: between(0.08, 0.2), delay: 0.5 + Math.random() });
        break;
      case 'countdown':
        for (let i = 0; i < 4; i++) this.play('cowbell', { volume: 0.5, delay: i * 0.4 });
        break;
      case 'night':
        break;
      default:
        this.play('knock', { at: FIRE_AT, volume: 0.6 });
        this.play('knock', { at: FIRE_AT, volume: 0.9, delay: 0.5, rate: 1.1 });
        this.play('thud', { at: FIRE_AT, volume: 0.9, delay: 1 });
    }
  }

  private turnOn() {
    if (this.speaker) return;
    try {
      this.speaker = new Speaker(makeSound('clearing')[0], makeSound('valley')[0]);
    } catch (error) {
      // Better a silent game than none.
      console.error(error);
      return;
    }
    const { speaker } = this;
    void this.loading.then(() => this.startLoops(speaker));
    void this.loadFarAway(speaker);
    this.applyVolumes();
  }

  /** `fireSpeed` is how fast the fire moves, from 0 to 1. */
  update(delta: number, camera: THREE.Camera, controls: Controls, cooler: Cooler, fireSpeed: number) {
    this.noticeLeft -= delta;
    this.notice.classList.toggle('shown', this.noticeLeft > 0);
    // Even when it's silent here, the others want to hear them. And they shouldn't pile up in a menu.
    const hits = this.game.take_hits();
    this.friends.keep(hits);
    if (!this.speaker) return;
    if (controls.active !== this.isActive) {
      this.isActive = controls.active;
      this.endPreview();
      this.speaker.setPaused(!controls.active);
    }
    if (!controls.active) {
      this.wasOpen = cooler.isOpen;
      return;
    }

    this.speaker.listenFrom(camera);
    this.hearFire(fireSpeed, delta);
    this.hearHits(hits);
    this.hearPlayer(delta, controls);
    this.hearCooler(cooler);
    this.hearAnimals(delta);
    this.hearCars(delta);

    const isSitting = this.game.spot() !== undefined;
    if (isSitting && !this.wasSitting) this.play('knock', { volume: 0.35, rate: 0.6 });
    this.wasSitting = isSitting;

    const isHeld = this.game.held_log() !== undefined;
    if (isHeld && !this.wasHeld) this.play('scrape', { volume: 0.5, rate: between(0.9, 1.1) });
    this.wasHeld = isHeld;

    const phase = this.game.phase();
    if (phase === Phase.Collapsed && this.lastPhase !== Phase.Collapsed) this.collapse();
    this.lastPhase = phase;
  }

  /** A log scored: more notes for more points, and the cans raining down. */
  score(points: number, at: THREE.Vector3) {
    const notes = Math.min(TUNE.length, 3 + Math.floor(points / 170));
    for (let i = 0; i < notes; i++) {
      this.play('woodNote', { volume: 0.4, rate: 2 ** (TUNE[i] / 12), delay: i * 0.075 });
    }
    if (points >= 700) this.play('fanfare', { volume: 0.22, delay: notes * 0.075 });
    const cans = Math.min(18, 5 + Math.floor(points / 60));
    for (let i = 0; i < cans; i++) {
      this.at.set(at.x + between(-1.8, 1.8), 0.1, at.z + between(-1.8, 1.8));
      const delay = 0.75 + 1.3 * Math.random();
      this.play('emptyCan', { at: this.at, volume: between(0.15, 0.45), rate: between(0.85, 1.2), delay });
    }
  }

  /** One of the last seconds before somebody is late: louder and higher every time. */
  countDown(seconds: number, isMine: boolean) {
    const rate = 1.5 * 2 ** (-seconds / 8);
    const volume = (isMine ? 1.3 : 0.5) / (1 + 0.12 * (seconds - 1));
    // Twice for the one who has to hurry, and a mad rattle at the end.
    const hits = !isMine ? 1 : seconds === 1 ? 6 : 2;
    for (let i = 0; i < hits; i++) this.play('cowbell', { volume, rate, delay: (i * 0.9) / Math.max(hits, 4), pan: i % 2 ? 0.3 : -0.3 });
  }

  /** Too late. */
  scold() {
    this.play('sadTrombone', { volume: 0.3 });
  }

  /** Out of the ice. */
  takeCan() {
    this.play('emptyCan', { volume: 0.12, rate: 0.75, pan: -0.2 });
  }

  openCan() {
    this.play('canOpening', { volume: 1.6, pan: -0.15 });
  }

  gulp() {
    this.play('gulp', { volume: 0.4, rate: between(0.92, 1.08) });
  }

  /** Nature takes its course. */
  finishBeer() {
    this.play('burp', { volume: 0.5, rate: between(0.85, 1.1), delay: 0.2 });
  }

  /** The empty joins the staff, on the right. */
  tapeCan() {
    this.play('emptyCan', { volume: 0.2, pan: 0.25 });
    this.play('tape', { volume: 0.35, pan: 0.25, rate: between(0.93, 1.07), delay: 0.08 });
  }

  /** The points reached the scoreboard, in the left corner. */
  bank() {
    this.play('register', { volume: 0.3, pan: -0.5 });
  }

  /** Recordings if there are any, or else the generated version. */
  private takesOf(name: RecordedName): AudioBuffer[] {
    const recorded = this.recorded[name];
    if (recorded) return recorded;
    if (name === 'night') return [];
    return makeSound(name === 'walking' || name === 'running' ? 'footstep' : name);
  }

  /** Makes the sounds that aren't recorded, one at a time so that nothing stutters. */
  private async prepare() {
    const { recorded } = this;
    for (const name of SOUND_NAMES) {
      if (recorded[name] || (name === 'footstep' && recorded.walking && recorded.running)) continue;
      await new Promise((resolve) => setTimeout(resolve, 50));
      makeSound(name);
    }
  }

  private startLoops(speaker: Speaker) {
    const [fire] = this.takesOf('fire');
    // The generated one joins up with itself as it is.
    this.fire = speaker.loop(fire, FIRE_AT, this.recorded.fire ? loopOf(fire) : undefined);
    const night = this.recorded.night?.[0];
    if (night) this.night = speaker.loop(night, undefined, loopOf(night));
    this.applyVolumes();
  }

  /** Comes in while playing, as nothing out there makes a sound right away. */
  private async loadFarAway(speaker: Speaker) {
    const load = async (url: string) => {
      try {
        this.calls.set(url, await speaker.load(url));
      } catch (error) {
        console.error(error);
      }
    };
    await Promise.all([...ANIMALS.flatMap(({ calls }) => calls), ...CARS.map(({ drive }) => drive)].map(load));
  }

  /** Someone out there is having a better night than their neighbours. */
  private hearCars(delta: number) {
    this.noCarsLeft -= delta;
    if (this.noCarsLeft > 0 || !this.speaker) return;
    this.noCarsLeft = between(...NO_CARS.between);
    const direction = between(0, Math.PI * 2);
    const car = pickByShare(CARS);
    // Either way along the road.
    const passing = between(PASSING.least, PASSING.most) * (Math.random() < 0.5 ? -1 : 1);
    const distance = between(ROAD.near, ROAD.far);
    this.driveBy(this.speaker, car.drive, direction, distance, passing);
    if (Math.random() > RACE.chance) return;
    const rival = pick(CARS.filter((other) => other !== car));
    this.driveBy(this.speaker, rival.drive, direction, distance, passing, between(...RACE.behind));
  }

  private driveBy(speaker: Speaker, drive: string, direction: number, distance: number = ROAD.near, passing: number = PASSING.most, delay = 0) {
    const sound = this.calls.get(drive);
    if (!sound) return;
    const options = { direction, distance, passing, delay, volume: carVolume(distance) * between(0.8, 1.1) * this.level('cars'), rate: between(0.95, 1.04) };
    if (import.meta.env.DEV) HEARD.push({ name: 'car', drive, time: performance.now(), ...options });
    return speaker.playFar(sound, options);
  }

  private hearAnimals(delta: number) {
    this.quietLeft -= delta;
    if (this.quietLeft > 0) return;
    const { animal, direction } = this.next ?? { animal: pickByShare(ANIMALS), direction: between(0, Math.PI * 2) };
    const isAnswer = this.next !== undefined;
    this.next = undefined;
    this.quietLeft = between(...QUIET.between);
    const call = this.calls.get(pick(animal.calls));
    if (!call) return;
    this.speaker?.playFar(call, {
      direction,
      distance: THREE.MathUtils.clamp(animal.distance + between(-0.15, 0.2), 0, 1),
      volume: animal.volume * between(0.7, 1.1) * this.level('animals'),
      rate: between(0.95, 1.05),
    });
    if (isAnswer || Math.random() > animal.answers) return;
    // From somewhere else entirely, so that it's clearly another one.
    this.next = { animal, direction: direction + between(1.5, 4.5) };
    this.quietLeft = call.duration + between(...QUIET.answer);
  }

  /** Returns how many seconds it takes, or 0 if it doesn't play. */
  private play(name: PlayedName, options: PlayOptions = {}, isFriend = false) {
    const volume = (options.volume ?? 1) * this.level(GROUPS[name]);
    const takes = this.takesOf(name);
    if (volume <= 0 || !takes.length) return 0;
    const sound = pick(takes);
    if (!this.speaker?.play(sound, { ...options, volume })) return 0;
    if (import.meta.env.DEV) {
      const { at, delay = 0 } = options;
      HEARD.push({ name, isFriend, volume, delay, time: performance.now(), at: at?.toArray() });
      if (HEARD.length > MAX_HEARD) HEARD.shift();
    }
    return (options.delay ?? 0) + sound.duration / (options.rate ?? 1);
  }

  private hearFire(speed: number, delta: number) {
    const level = this.game.fire_level();
    const flare = this.game.fire_flare();
    // Deep and slow while the tower is frozen, as the flames are.
    this.fireSound = [0.7 + 1.2 * Math.min(1.4, level + flare * 0.5), 0.5 + 0.5 * speed];
    this.applyFire();
    const jump = flare - this.lastFlare;
    this.lastFlare = flare;
    const bursts = jump > SPARK_THRESHOLD ? Math.min(12, Math.round(jump * 14)) : 0;
    for (let i = 0; i < bursts; i++) this.pop(between(0.3, 0.9), Math.random() ** 2 * 0.7);
    if (Math.random() < delta * 0.9 * level * speed) this.pop(between(0.15, 0.7), 0);
  }

  private pop(volume: number, delay: number) {
    this.at.set(between(-0.3, 0.3), 0.3, between(-0.3, 0.3));
    this.play('firePop', { at: this.at, volume, rate: between(0.7, 1.4), delay });
  }

  private hearHits(hits: Float32Array) {
    for (let i = 0; i < hits.length; i += HIT_SIZE) {
      const [log, x, y, z, speed, onWood] = hits.subarray(i, i + HIT_SIZE);
      const { name, volume, rate } = soundOf(log, speed, onWood > 0);
      this.at.set(x, y, z);
      this.play(name, { at: this.at, volume, rate });
    }
  }

  private hearPlayer(delta: number, controls: Controls) {
    this.at.set(this.game.player_x(), 0, this.game.player_z());
    // Measured, so that pushing against the cabin doesn't sound like walking.
    const distance = this.at.distanceTo(this.lastPlace);
    this.lastPlace.copy(this.at);
    const isFlying = controls.isAirborne;
    if (isFlying && !this.wasFlying) this.play('walking', { volume: 0.4, rate: between(1.1, 1.2) });
    if (!isFlying && this.wasFlying) {
      // Both feet, almost together, and heavier than a step.
      for (const side of [-1, 1]) {
        this.play('running', { volume: 0.55, rate: between(0.75, 0.85), pan: side * 0.15, delay: Math.random() * 0.04 });
      }
      this.walked = 0;
    }
    this.wasFlying = isFlying;
    if (isFlying || delta === 0) return;
    if (distance === 0) {
      // Standing still, so the next step is heard as soon as it's taken.
      this.walked = STRIDE.walk * 0.7;
      return;
    }
    const isRunning = distance / delta > WALKING_SPEED;
    this.walked += distance;
    if (this.walked < (isRunning ? STRIDE.run : STRIDE.walk)) return;
    this.walked = 0;
    this.foot = -this.foot;
    this.play(isRunning ? 'running' : 'walking', {
      volume: (isRunning ? 0.5 : 0.28) * between(0.85, 1.15),
      rate: between(0.92, 1.08),
      pan: this.foot * 0.12,
    });
  }

  private hearCooler(cooler: Cooler) {
    const { isOpen } = cooler;
    if (isOpen === this.wasOpen) return;
    this.wasOpen = isOpen;
    if (this.friends.isLidQuiet) return;
    this.at.setFromMatrixPosition(cooler.matrixWorld).y += 0.6;
    if (isOpen) this.play('coolerOpening', { at: this.at, volume: 0.8 });
    // The lid takes a moment to come down.
    else this.play('coolerClosing', { at: this.at, volume: 0.9, delay: 0.35 });
  }

  private collapse() {
    this.play('collapse', { at: FIRE_AT, volume: 1.1 });
    this.play('sadTrombone', { volume: 0.3, delay: 1 });
  }

  private level(group: SoundGroup) {
    return loudness(settings.values.levels[group]);
  }

  private applyFire() {
    const [volume, rate] = this.fireSound;
    this.fire?.set(volume * this.level('fire'), rate);
  }

  private applyVolumes() {
    const { muted, volume } = settings.values;
    this.speaker?.setVolume(muted ? 0 : loudness(volume));
    this.applyFire();
    this.night?.set(NIGHT_VOLUME * this.level('night'), 1);
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event)) return;
    let { volume, muted } = settings.values;
    // By what the key types, as these move around between keyboards.
    if (event.key.toLowerCase() === 'm') {
      if (event.repeat) return;
      muted = !muted;
    } else if (event.key === '+' || event.key === '=' || event.key === '-') {
      const change = event.key === '-' ? -VOLUME_STEP : VOLUME_STEP;
      volume = THREE.MathUtils.clamp(Math.round((volume + change) * 10) / 10, 0, 1);
      muted = false;
    } else {
      return;
    }
    settings.set({ volume, muted });
    setText(this.notice, muted ? 'Sound off' : `Volume ${Math.round(volume * 100)}%`);
    this.noticeLeft = NOTICE_SECONDS;
  };
}

import { MathUtils } from 'three/webgpu';
import { GAME_EFFECTS, type GameEffect, isOnByDefault } from './visuals/effects';

/** Each kind of sound with its own volume, in the order they're listed. */
export const SOUND_GROUPS = {
  fire: 'Fire',
  night: 'Crickets and wind',
  animals: 'Owls and coyotes',
  cars: 'Distant cars',
  steps: 'Footsteps',
  logs: 'Logs and collapse',
  cooler: 'Cooler and beer',
  points: 'Points and trombone',
  countdown: 'Countdown cowbell',
} as const;

export type SoundGroup = keyof typeof SOUND_GROUPS;

const KEY = 'settings';
/** These were saved on their own before there was a settings page. */
const OLD_VOLUME_KEY = 'volume';
const OLD_MUTED_KEY = 'muted';
/** Goes up when a default changes, as all settings are saved together, touched or not. */
const REVISION = 2;
/** It was much too loud, so whoever still has this gets the new one, once. */
const OLD_DEFAULT_VOLUME = 0.8;

const DEFAULTS = {
  /** 1 is normal. */
  mouseSpeed: 1,
  invertY: false,
  /** How strongly the player sees being drunk. 1 is as intended. */
  drunkEffects: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.4 : 1,
  /** Which visual effects are on. */
  effects: Object.fromEntries(GAME_EFFECTS.map((name) => [name, isOnByDefault(name)])) as Record<GameEffect, boolean>,
  /** Everything together, from 0 to 1. */
  volume: 0.3,
  muted: false,
  /** 1 is as loud as it was made, and 2 the most. */
  levels: Object.fromEntries(Object.keys(SOUND_GROUPS).map((group) => [group, 1])) as Record<SoundGroup, number>,
};

type Values = typeof DEFAULTS;

/** What the player prefers, remembered in the browser. */
class Settings {
  readonly values = load();
  private readonly listeners: (() => void)[] = [];

  /** Calls back after every change. */
  onChange(listener: () => void) {
    this.listeners.push(listener);
  }

  set(changes: Partial<Values>) {
    Object.assign(this.values, changes);
    localStorage.setItem(KEY, JSON.stringify({ ...this.values, revision: REVISION }));
    this.listeners.forEach((listener) => listener());
  }

  setLevel(group: SoundGroup, level: number) {
    this.set({ levels: { ...this.values.levels, [group]: level } });
  }

  setEffect(name: GameEffect, isOn: boolean) {
    this.set({ effects: { ...this.values.effects, [name]: isOn } });
  }

  setAllEffects(isOn: boolean) {
    this.set({ effects: Object.fromEntries(GAME_EFFECTS.map((name) => [name, isOn])) as Values['effects'] });
  }

  reset() {
    this.set({ ...DEFAULTS, effects: { ...DEFAULTS.effects }, levels: { ...DEFAULTS.levels } });
  }
}

function load(): Values {
  const saved = read();
  if ((saved.revision ?? 1) < 2 && saved.volume === OLD_DEFAULT_VOLUME) saved.volume = undefined;
  const number = (value: unknown, fallback: number, min: number, max: number) =>
    typeof value === 'number' && Number.isFinite(value) ? MathUtils.clamp(value, min, max) : fallback;
  const levels = { ...DEFAULTS.levels };
  for (const group of Object.keys(levels) as SoundGroup[]) {
    levels[group] = number(saved.levels?.[group], 1, 0, 2);
  }
  const effects = { ...DEFAULTS.effects };
  for (const name of GAME_EFFECTS) effects[name] = saved.effects?.[name] ?? effects[name];
  return {
    effects,
    mouseSpeed: number(saved.mouseSpeed, DEFAULTS.mouseSpeed, 0.2, 3),
    invertY: saved.invertY === true,
    drunkEffects: number(saved.drunkEffects, DEFAULTS.drunkEffects, 0, 1),
    volume: number(saved.volume, DEFAULTS.volume, 0, 1),
    muted: saved.muted === true,
    levels,
  };
}

function read(): Partial<Values> & { revision?: number } {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved && typeof saved === 'object') return saved;
  } catch {
    // Damaged, so start afresh.
  }
  const volume = localStorage.getItem(OLD_VOLUME_KEY);
  return {
    volume: volume === null ? undefined : Number(volume),
    muted: localStorage.getItem(OLD_MUTED_KEY) === 'true',
  };
}

export const settings = new Settings();

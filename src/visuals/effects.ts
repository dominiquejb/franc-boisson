/** Every effect on the test page, in the order of VISUALS.md. */
export const EFFECTS = {
  beams: ['Air', 'Fire beams', 'Firelight shining through the gaps in the tower'],
  smoke: ['Air', 'Smoke', 'Rises from the fire and leans with the wind'],
  mist: ['Air', 'Ground mist', 'Thin fog over the ground, lit by the fire'],
  shimmer: ['Air', 'Heat shimmer', 'Air wobbling above the flames'],
  haze: ['Air', 'Lit-up haze', 'A warm halo around the fire, lamp and windows'],
  contact: ['Light', 'Contact shadows', 'Darkness where things touch (ambient occlusion)'],
  moon: ['Light', 'Moon shadows', 'A stronger moon, with trees and cabin casting shadows'],
  rim: ['Light', 'Rim light', 'A thin moonlit edge on nearby shapes'],
  grade: ['Film', 'Colour grading', 'Hot orange against deep blue'],
  vignette: ['Film', 'Dark corners', 'Pulls the eye to the middle'],
  grain: ['Film', 'Film grain', 'A little noise, like real film'],
  focus: ['Film', 'Background blur', 'The world as a tiny model'],
  wind: ['World', 'Wind in the trees', 'Treetops sway'],
  milkyWay: ['World', 'Milky Way', 'A band of star clouds'],
  aurora: ['World', 'Northern lights', 'For when things get weird'],
  embers: ['World', 'Glowing cracks', 'Burning logs glow from the inside'],
  wet: ['World', 'Wet ground', 'Puddles that catch the firelight'],
  pixels: ['Something else entirely', 'Pixelated wood', 'The Valheim way'],
  split: ['Something else entirely', 'Split colours', 'For the very drunk'],
  blackout: ['Something else entirely', '1997 blackout', 'Huge pixels, few colours'],
} as const satisfies Record<string, readonly [group: string, name: string, hint: string]>;

export type Effect = keyof typeof EFFECTS;
export const NAMES = Object.keys(EFFECTS) as Effect[];

const MOOD: Effect[] = ['shimmer', 'haze', 'grade', 'vignette', 'grain', 'wind'];
export const PRESETS: Record<string, Effect[]> = {
  Nothing: [],
  'Cheap mood pack': MOOD,
  'My pick': [...MOOD, 'beams', 'smoke', 'mist', 'contact', 'rim', 'embers'],
  'Everything nice': NAMES.filter((name) => EFFECTS[name][0] !== 'Something else entirely'),
};

const KEY = 'visuals';

/** Which effects are on, and how strong each one is. Remembered between visits. */
export class Choices {
  readonly on = new Set<Effect>();
  readonly amounts = Object.fromEntries(NAMES.map((name) => [name, 1])) as Record<Effect, number>;

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      this.use(saved.on ?? PRESETS['My pick']);
      for (const name of NAMES) this.amounts[name] = saved.amounts?.[name] ?? 1;
    } catch {
      this.use(PRESETS['My pick']);
    }
  }

  use(names: Effect[]) {
    this.on.clear();
    for (const name of names) if (name in EFFECTS) this.on.add(name);
  }

  save() {
    localStorage.setItem(KEY, this.toString());
  }

  toString() {
    return JSON.stringify({ on: [...this.on], amounts: this.amounts });
  }
}

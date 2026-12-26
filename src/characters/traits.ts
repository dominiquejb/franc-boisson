import { COLOURS, type LIMITS, type Look, RANGES, SEEDS } from './looks';
import { choiceRow, colourRow, type Row, sliderRow } from './rows';

const COLOUR_NAMES = { skin: 'Skin', hair: 'Hair', iris: 'Eyes', shirt: 'Shirt', hatColor: 'Hat' } as const;
const SHAPE_NAMES = { width: 'Head width', jowls: 'Jowls', lumps: 'Lumps', eyes: 'Eyes', nose: 'Nose' } as const;
const FULL_SET = 9;

export const addTitle = (parent: HTMLElement, text: string) =>
  parent.append(Object.assign(document.createElement('h2'), { textContent: text }));

/** A row for everything that makes one character different from the next. */
export class Traits {
  private readonly rows = new Map<keyof Look, Row<never>>();

  /** `usual` is what a double-click on a slider goes back to. */
  constructor(
    private readonly parent: HTMLElement,
    private readonly limits: typeof LIMITS,
    private readonly usual: () => Look,
    private readonly onChange: (change: Partial<Look>) => void,
  ) {
    addTitle(parent, 'Colours');
    for (const key of Object.keys(COLOUR_NAMES) as (keyof typeof COLOUR_NAMES)[]) {
      this.add(key, colourRow(COLOUR_NAMES[key], COLOURS[key], (value) => onChange({ [key]: value })));
    }
    addTitle(parent, 'Style');
    this.add('hat', choiceRow('Hat', [['tuque', 'Tuque'], ['cap', 'Cap'], ['none', 'None']], (hat) => onChange({ hat })));
    this.add('hairStyle', choiceRow('Hair', [['short', 'Short'], ['mullet', 'Mullet'], ['bald', 'Bald']], (hairStyle) => onChange({ hairStyle })));
    this.add('facial', choiceRow('Face', [['none', 'Shaved'], ['moustache', 'Moustache'], ['beard', 'Beard']], (facial) => onChange({ facial })));
    addTitle(parent, 'Potato');
    for (const key of Object.keys(SHAPE_NAMES) as (keyof typeof SHAPE_NAMES)[]) this.addSlider(key);
    this.addSlider('seed');
    const teeth = [[FULL_SET, 'No'], [0, '1'], [1, '2'], [2, '3'], [3, '4'], [4, '5'], [5, '6']] as const;
    this.add('missingTooth', choiceRow<number>('Lost tooth', teeth, (missingTooth) => onChange({ missingTooth })));
  }

  show(look: Look) {
    // Any number without a tooth is a full set.
    const shown = { ...look, missingTooth: look.missingTooth > 5 ? FULL_SET : look.missingTooth };
    for (const [key, row] of this.rows) row.show(shown[key] as never);
  }

  private add<K extends keyof Look>(key: K, row: Row<Look[K]>) {
    this.rows.set(key, row);
    this.parent.append(row.element);
  }

  private addSlider(key: 'seed' | keyof typeof SHAPE_NAMES) {
    const [label, [min, max], settings] =
      key === 'seed' ? ['Which lumps', [0, SEEDS - 1], { step: 1 }] as const : [SHAPE_NAMES[key], this.limits[key], { usual: RANGES[key] }] as const;
    const row = sliderRow(label, { min, max, ...settings }, (value) => this.onChange({ [key]: value }), () => {
      const value = this.usual()[key];
      row.show(value);
      this.onChange({ [key]: value });
    });
    this.add(key, row);
  }
}

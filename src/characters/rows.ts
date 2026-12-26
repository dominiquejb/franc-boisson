/*
 * The rows of the character builder. Each shows one setting, and tells when it's changed by
 * hand. Call `show` when it changes in any other way.
 */

import './rows.css';

export interface Row<T> {
  element: HTMLElement;
  show(value: T): void;
}

interface Slider {
  min: number;
  max: number;
  step?: number;
  /** What's usual, for the orange part. */
  usual?: readonly [number, number];
}

const create = <K extends keyof HTMLElementTagNameMap>(tag: K, traits: Record<string, string> = {}) =>
  Object.assign(document.createElement(tag), traits) as HTMLElementTagNameMap[K];

function createRow(label: string) {
  const element = create('div', { className: 'row' });
  element.append(create('span', { textContent: label }));
  return element;
}

/** `onReset` is for a double-click. */
export function sliderRow(
  label: string, { min, max, step = 0.01, usual }: Slider, onChange: (value: number) => void, onReset: () => void,
): Row<number> {
  const element = createRow(label);
  const input = create('input', { type: 'range', min: String(min), max: String(max), step: String(step), ariaLabel: label });
  const output = create('output');
  const [from, to] = (usual ?? [min, min]).map((value) => `${((value - min) / (max - min)) * 100}%`);
  input.style.setProperty('--from', from);
  input.style.setProperty('--to', to);
  const show = (value: number) => {
    // Not while it's being dragged, or it would fight back.
    if (input.valueAsNumber !== value) input.value = String(value);
    output.textContent = step >= 1 ? String(value) : value.toFixed(2);
  };
  input.addEventListener('input', () => {
    show(input.valueAsNumber);
    onChange(input.valueAsNumber);
  });
  input.addEventListener('dblclick', onReset);
  element.append(input, output);
  return { element, show };
}

export function choiceRow<T extends string | number>(
  label: string, choices: readonly (readonly [value: T, name: string])[], onChange: (value: T) => void,
): Row<T> {
  const element = createRow(label);
  const list = create('div', { className: 'choices' });
  const buttons = choices.map(([value, name]) => {
    const button = create('button', { textContent: name });
    button.addEventListener('click', () => {
      show(value);
      onChange(value);
    });
    return button;
  });
  const show = (value: T) => buttons.forEach((button, i) => (button.ariaPressed = String(choices[i][0] === value)));
  list.append(...buttons);
  element.append(list);
  return { element, show };
}

/** The game's own colours, and one for anything else. */
export function colourRow(label: string, colours: readonly number[], onChange: (value: number) => void): Row<number> {
  const { element, show: press } = swatchRow(label, colours.map((colour, i) => [colour, `${label} ${i + 1}`, colour] as const), onChange);
  const input = create('input', { type: 'color', ariaLabel: `${label}, any colour`, title: 'Any colour' });
  const show = (value: number) => {
    press(value);
    input.value = toHex(value);
  };
  input.addEventListener('input', () => {
    const value = Number.parseInt(input.value.slice(1), 16);
    press(value);
    onChange(value);
  });
  element.querySelector('.choices')!.append(input);
  return { element, show };
}

/** Squares of colour. Their names show when the mouse is on them. */
export function swatchRow<T extends number>(
  label: string, choices: readonly (readonly [value: T, name: string, colour: number])[], onChange: (value: T) => void,
): Row<T> {
  const row = choiceRow(label, choices.map(([value]) => [value, ''] as const), onChange);
  row.element.querySelectorAll('button').forEach((button, i) => {
    const [, name, colour] = choices[i];
    Object.assign(button, { className: 'swatch', ariaLabel: name, title: name });
    button.style.backgroundColor = toHex(colour);
  });
  return row;
}

const toHex = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

export const find = <E extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<E>(selector)!;

/** Whether a key press belongs to a text field rather than the game. */
export const isTyping = ({ target }: KeyboardEvent) => target instanceof HTMLInputElement && target.type === 'text';

export function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

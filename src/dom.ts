export const find = <E extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<E>(selector)!;

export function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

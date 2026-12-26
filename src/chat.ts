import { find } from './dom';
import { MAX_TEXT } from './net/protocol';

/** How many lines fit, and how long each one stays. */
const MOST_LINES = 7;
const LINE_MS = 14_000;

/** Typed heckling. Nothing is kept: you see what's said while you're there, and then it's gone. */
export class Chat {
  private readonly lines = find('#lines');
  private readonly input = find<HTMLInputElement>('#chat input');

  /** `canTalk` is whether Enter opens it now. `send` gets what was typed. */
  constructor(canTalk: () => boolean, send: (text: string) => void) {
    this.input.maxLength = MAX_TEXT;
    window.addEventListener('keydown', (event) => {
      if (event.code !== 'Enter' || event.repeat || !canTalk()) return;
      event.preventDefault();
      this.input.hidden = false;
      this.input.focus();
    });
    this.input.addEventListener('keydown', (event) => {
      // Or typing would walk, mute and restart.
      event.stopPropagation();
      if (event.isComposing || (event.code !== 'Enter' && event.code !== 'Escape')) return;
      const text = this.input.value.trim();
      if (event.code === 'Enter' && text) send(text);
      this.input.blur();
    });
    this.input.addEventListener('blur', () => {
      this.input.value = '';
      this.input.hidden = true;
    });
  }

  /** Without a name, it's the game talking. */
  add(text: string, name?: string) {
    const line = document.createElement('p');
    if (name) line.append(Object.assign(document.createElement('b'), { textContent: name }), ' ');
    line.append(text);
    this.lines.append(line);
    while (this.lines.childElementCount > MOST_LINES) this.lines.firstElementChild!.remove();
    setTimeout(() => line.remove(), LINE_MS);
  }
}

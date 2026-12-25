import { find, setText } from './dom';
import { settings, SOUND_GROUPS, type SoundGroup } from './settings';
import { EFFECTS, GAME_EFFECTS } from './visuals/effects';

const percent = (value: number) => `${Math.round(value * 100)}%`;

interface Slider {
  label: string;
  min: number;
  max: number;
  get: () => number;
  set: (value: number) => void;
  /** Lets the player hear or see the difference, once they let go. */
  onRelease?: () => void;
}

/** Shown when the game is paused, and from the start menu. */
export class SettingsPage {
  private readonly root = find('#settings');
  private readonly muted = find<HTMLInputElement>('#muted');
  private readonly invert = find<HTMLInputElement>('#invert-y');
  private readonly refreshers: (() => void)[] = [];
  private openedFromMenu = false;

  /** `preview` plays an example of a kind of sound, or of everything. */
  constructor(preview: (group?: SoundGroup) => void, onResume: () => void) {
    this.addSlider('#mouse-settings', {
      label: 'Mouse speed',
      min: 0.2,
      max: 3,
      get: () => settings.values.mouseSpeed,
      set: (mouseSpeed) => settings.set({ mouseSpeed }),
    });
    this.addSlider('#view-settings', {
      label: 'Blur and swaying',
      min: 0,
      max: 1,
      get: () => settings.values.drunkEffects,
      set: (drunkEffects) => settings.set({ drunkEffects }),
    });
    this.addEffects();
    this.addSlider('#sound-settings', {
      label: 'Everything',
      min: 0,
      max: 1,
      get: () => settings.values.volume,
      set: (volume) => settings.set({ volume, muted: false }),
      onRelease: () => preview(),
    });
    for (const [group, label] of Object.entries(SOUND_GROUPS) as [SoundGroup, string][]) {
      this.addSlider('#sound-settings', {
        label,
        min: 0,
        max: 2,
        get: () => settings.values.levels[group],
        set: (level) => settings.setLevel(group, level),
        onRelease: () => preview(group),
      });
    }
    this.muted.addEventListener('change', () => {
      settings.set({ muted: this.muted.checked });
      if (!this.muted.checked) preview();
    });
    this.invert.addEventListener('change', () => settings.set({ invertY: this.invert.checked }));
    find('#reset-settings').addEventListener('click', () => settings.reset());
    find('#open-settings').addEventListener('click', () => (this.openedFromMenu = true));
    find('#close-settings').addEventListener('click', () => {
      if (this.openedFromMenu) this.close();
      else onResume();
    });
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && this.openedFromMenu) this.close();
    });
    settings.onChange(() => this.refresh());
    this.refresh();
    if (import.meta.env.DEV) this.addCopyButton();
  }

  update(isMenuOpen: boolean, isPaused: boolean) {
    if (!isMenuOpen) this.openedFromMenu = false;
    const isShown = isMenuOpen ? this.openedFromMenu : isPaused;
    if (isShown === !this.root.hidden) return;
    this.root.hidden = !isShown;
    find('#menu').inert = isShown || !isMenuOpen;
    if (!isShown) return;
    setText(find('#settings h2'), isMenuOpen ? 'Settings' : 'Paused');
    setText(find('#close-settings'), isMenuOpen ? 'Done' : 'Keep playing');
    find('#close-settings').focus();
  }

  private close() {
    this.openedFromMenu = false;
    this.update(true, false);
    find('#open-settings').focus();
  }

  private refresh() {
    this.muted.checked = settings.values.muted;
    this.invert.checked = settings.values.invertY;
    this.refreshers.forEach((refresh) => refresh());
  }

  private addEffects() {
    const list = find('#effect-settings');
    for (const name of GAME_EFFECTS) {
      const [, title, hint] = EFFECTS[name];
      const row = Object.assign(document.createElement('label'), { className: 'check', title: hint });
      const box = Object.assign(document.createElement('input'), { type: 'checkbox' });
      row.append(box, title);
      list.append(row);
      box.addEventListener('change', () => settings.setEffect(name, box.checked));
      this.refreshers.push(() => (box.checked = settings.values.effects[name]));
    }
    const all = find<HTMLButtonElement>('#all-effects');
    const areAllOn = () => GAME_EFFECTS.every((name) => settings.values.effects[name]);
    all.addEventListener('click', () => settings.setAllEffects(!areAllOn()));
    this.refreshers.push(() => setText(all, areAllOn() ? 'Turn all off' : 'Turn all on'));
  }

  private addSlider(parent: string, { label, min, max, get, set, onRelease }: Slider) {
    const row = document.createElement('label');
    row.className = 'slider';
    const name = document.createElement('span');
    name.textContent = label;
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step: 0.05 });
    const value = document.createElement('output');
    row.append(name, input, value);
    find(parent).append(row);
    input.addEventListener('input', () => set(input.valueAsNumber));
    if (onRelease) input.addEventListener('change', onRelease);
    this.refreshers.push(() => {
      input.value = String(get());
      value.textContent = percent(get());
      input.setAttribute('aria-valuetext', percent(get()));
    });
  }

  /** On the dev server, for turning well-tuned volumes into the new normal. */
  private addCopyButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Copy levels';
    button.addEventListener('click', async () => {
      const levels = Object.entries(settings.values.levels).map(([group, level]) => `${group} ${percent(level)}`);
      await navigator.clipboard.writeText(`Sound levels: ${levels.join(', ')}`);
      button.textContent = 'Copied!';
      setTimeout(() => (button.textContent = 'Copy levels'), 1500);
    });
    find('#reset-settings').after(button);
  }
}

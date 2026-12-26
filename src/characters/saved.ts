import { COLOURS, FIRST_LOOK, LIMITS, type Look, SEEDS, STYLES } from './looks';

/*
 * Characters as text: to keep them in the browser, to send them to friends, for the address of
 * the builder, and as a line for named.ts.
 */

const isColour = (key: string) => key in COLOURS;
const asText = (key: string, value: string | number) => {
  if (typeof value === 'string') return value;
  return isColour(key) ? `0x${value.toString(16).padStart(6, '0')}` : String(Math.round(value * 100) / 100);
};

export function toAddress(look: Look, name = '') {
  const traits = Object.entries(look).map(([key, value]) => [key, asText(key, value)]);
  return new URLSearchParams([...(name ? [['name', name]] : []), ...traits]).toString();
}

/** Anything that's missing or makes no sense comes from the first look. */
export function fromAddress(text: string): { look: Look; name: string } {
  const given = new URLSearchParams(text);
  const traits = Object.entries(FIRST_LOOK).map(([key, usual]) => {
    const value = given.get(key);
    if (value === null || value === '') return [key, usual];
    if (key in STYLES) {
      const styles: readonly string[] = STYLES[key as keyof typeof STYLES];
      return [key, styles.includes(value) ? value : usual];
    }
    return [key, Number.isFinite(Number(value)) ? Number(value) : usual];
  });
  return { look: Object.fromEntries(traits) as Look, name: given.get('name') ?? '' };
}

/** For what comes from somebody else, or from an older version: nobody gets a head the size of the cabin. */
export function fromPlayer(text: string): Look {
  const { look } = fromAddress(text);
  const whole = (value: number, most: number) => Math.round(Math.min(most, Math.max(0, value)));
  for (const key of Object.keys(COLOURS) as (keyof typeof COLOURS)[]) look[key] = whole(look[key], 0xffffff);
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const [least, most] = LIMITS[key];
    look[key] = Math.min(most, Math.max(least, look[key]));
  }
  look.seed = whole(look.seed, SEEDS - 1);
  look.missingTooth = whole(look.missingTooth, 9);
  return look;
}

/** What to paste into the list in named.ts. */
export function toLine(look: Look, name: string) {
  const traits = Object.entries(look).map(([key, value]) => `${key}: ${typeof value === 'string' ? `'${value}'` : asText(key, value)}`);
  return `  ${JSON.stringify(name || 'Nobody')}: {\n    ${traits.slice(0, 6).join(', ')},\n    ${traits.slice(6).join(', ')},\n  },\n`;
}

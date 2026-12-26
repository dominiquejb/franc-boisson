import { isRoomCode } from './protocol';

const FIRST = [
  'grosse', 'petite', 'vieille', 'belle', 'folle', 'grande', 'croche', 'chaude', 'frette', 'molle', 'sale', 'douce',
  'ronde', 'tannante', 'bizarre', 'fameuse',
];
const SECOND = [
  'buche', 'tuque', 'biere', 'poutine', 'mitaine', 'roche', 'moufette', 'canisse', 'patate', 'corneille', 'marmotte',
  'chaloupe', 'galette', 'sacoche', 'brosse', 'guitare',
];

/** The room in the address of this page, if any, such as `#grosse-buche-4823`. */
export function invitedTo() {
  const code = location.hash.slice(1);
  return isRoomCode(code) ? code : undefined;
}

/** Makes up a room, and puts it in the address, so that reloading comes back to it. */
export function createRoomCode() {
  const [a, b, c] = crypto.getRandomValues(new Uint32Array(3));
  const code = `${FIRST[a % FIRST.length]}-${SECOND[b % SECOND.length]}-${String(c % 10_000).padStart(4, '0')}`;
  history.replaceState(null, '', `#${code}`);
  return code;
}

/** Returns false if the browser doesn't allow it. The link is also in the address bar. */
export async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    return true;
  } catch {
    return false;
  }
}

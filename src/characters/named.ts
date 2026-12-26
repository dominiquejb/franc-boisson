import { type Look, lookFrom, SEEDS } from './looks';
import { fromPlayer } from './saved';

/*
 * NAMED CHARACTERS. Whoever types one of these names on the start menu is that character, and
 * can't change it. Any other name gives a face too, always the same one, made up from its letters.
 *
 * To add one, copy a line and change it. Capitals, accents and spaces in the name don't matter,
 * and it can't be longer than 16 letters. Leave out any trait, and it's made up from the name,
 * the same every time. The easiest way to make one is the character builder, at /characters.html
 * on the dev server: it copies the line for you.
 *
 *   skin, hair, iris, shirt, hatColor   colours, such as 0xb3221d
 *   hat                                 'tuque', 'cap' or 'none'
 *   hairStyle                           'short', 'mullet' or 'bald'
 *   facial                              'none', 'moustache' or 'beard'
 *   width                               of the head: 0.88 thin, 1.12 wide
 *   jowls                               0.05 light, 0.32 heavy
 *   lumps                               0.5 smooth, 1.4 potato
 *   eyes                                size: 0.88 small, 1.15 big
 *   nose                                size: 0.8 small, 1.35 big
 *   missingTooth                        0 to 5, or 9 for a full set
 *   seed                                any whole number: where the lumps are, how crooked the teeth
 */
const NAMED: Record<string, Partial<Look>> = {
  // An example, until there are real ones.
  Placeholder: {
    skin: 0xf0c3a0, hair: 0xb5622a, iris: 0x4f8a4a, shirt: 0xe04a8b, hat: 'tuque', hatColor: 0xe04a8b,
    hairStyle: 'mullet', facial: 'moustache', width: 1.12, jowls: 0.32, eyes: 1.15, nose: 1.35, missingTooth: 2,
  },
};

/** `Ti-Guy`, `ti guy` and `TI-GÜY` are all the same person. */
export const simplify = (name: string) => name.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const characters = new Map(Object.entries(NAMED).map(([name, traits]) => [simplify(name), traits]));

/** Whether it's one of the names above. */
export const isNamed = (name: string) => characters.has(simplify(name));

/**
 * What somebody with this name looks like: the character above, or what they `chose`, or else
 * whatever the name happens to give. Everyone's computer gives the same answer.
 */
export function lookOf(name: string, chosen?: string): Look {
  const key = simplify(name);
  const traits = characters.get(key);
  if (!traits && chosen) return fromPlayer(chosen);
  const seed = [...key].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) % SEEDS, 7);
  return { ...lookFrom(seed), ...traits };
}

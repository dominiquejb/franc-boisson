import list from '../shouts.txt?raw';

interface Section {
  /** Fewest points that get a shout from this section, `FAIL` or `LATE`. */
  least: number;
  shouts: string[];
}

/** Below any score. */
const FAIL = -1;
const LATE = -2;

/** Reads the format explained at the top of `shouts.txt`. */
function parse(text: string): Section[] {
  const sections: Section[] = [];
  let section: Section = { least: 0, shouts: [] };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const heading = line.match(/^\[\s*(\d+).*\]$/);
    if (/^\[\s*fail\s*\]$/i.test(line)) section = { least: FAIL, shouts: [] };
    else if (/^\[\s*late\s*\]$/i.test(line)) section = { least: LATE, shouts: [] };
    else if (heading) section = { least: Number(heading[1]), shouts: [] };
    else if (section.shouts.push(line) === 1) sections.push(section);
  }
  return sections.sort((a, b) => b.least - a.least);
}

const sections = parse(list);
let last = '';

/** A random shout for this many points, avoiding the same one twice in a row. */
export function pickShout(points: number) {
  const shouts = sections.find(({ least }) => points >= least)?.shouts ?? [];
  const fresh = shouts.filter((shout) => shout !== last);
  const choices = fresh.length ? fresh : shouts;
  last = choices[Math.floor(Math.random() * choices.length)] ?? '';
  return last;
}

/** A random shout for dropping the tower. */
export const pickFailShout = () => pickShout(FAIL);

/** A random shout for keeping everybody waiting. */
export const pickLateShout = () => pickShout(LATE);

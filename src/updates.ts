import { version } from '../package.json';
import { find, setText } from './dom';

const CHECK_MS = 2 * 60_000;
/** The last version this tab refreshed for, and when. */
const TRIED_KEY = 'refreshed-for';
/** In case a refresh changes nothing, so that it doesn't go on forever. */
const TRY_AGAIN_MS = 60_000;

/**
 * Keeps everybody on the published version, as friends can only play together on the same one.
 * It looks at `version.txt`, which every build writes, and refreshes the page when that says
 * something else and there's no tower to lose.
 */
export class Updates {
  private readonly label = find('#version');
  private latest = version;
  private isRefreshing = false;

  constructor() {
    const isFresh = sessionStorage.getItem(TRIED_KEY)?.startsWith(`${version} `);
    setText(this.label, isFresh ? `v${version} · fresh out of the cooler` : `v${version}`);
    // The dev server has no such file, and refreshes by itself.
    if (import.meta.env.DEV) return;
    this.check();
    setInterval(() => this.check(), CHECK_MS);
    document.addEventListener('visibilitychange', () => this.check());
  }

  /** Looks right away, on top of every two minutes. */
  check() {
    if (!import.meta.env.DEV && !document.hidden) void this.look();
  }

  /** Refreshes the page if there's a reason to. `beforehand` is called just before. */
  update(isGoodMoment: boolean, beforehand: () => void) {
    if (isGoodMoment && this.latest !== version && !this.isRefreshing) void this.refresh(beforehand);
  }

  private async look() {
    // The address is new every time, as copies along the way can be ten minutes old.
    const text = await read(`version.txt?${Date.now()}`, 'no-store');
    if (!text || !/^\d+\.\d+\.\d+$/.test(text.trim())) return;
    this.latest = text.trim();
    if (this.latest === version) return;
    setText(this.label, `v${version} · v${this.latest} is out! You get it with the next fire.`);
  }

  private async refresh(beforehand: () => void) {
    this.isRefreshing = true;
    const { latest } = this;
    const [tried, at] = (sessionStorage.getItem(TRIED_KEY) ?? '').split(' ');
    const isTooSoon = tried === latest && Date.now() - Number(at) < TRY_AGAIN_MS;
    // The page itself can arrive later than the version file. This also replaces the browser's copy.
    const page = isTooSoon ? undefined : await read(location.pathname, 'reload');
    const ourScript = new URL(import.meta.url).pathname.split('/').pop()!;
    if (page && !page.includes(ourScript)) {
      beforehand();
      sessionStorage.setItem(TRIED_KEY, `${latest} ${Date.now()}`);
      location.reload();
      return;
    }
    // Until the next look.
    this.latest = version;
    this.isRefreshing = false;
  }
}

async function read(address: string, cache: RequestCache) {
  try {
    const response = await fetch(address, { cache });
    return response.ok ? await response.text() : undefined;
  } catch {
    // Offline. The game goes on.
  }
}

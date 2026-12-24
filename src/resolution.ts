/** Slower than this on average, in milliseconds per frame, and the picture gets coarser. */
const TOO_SLOW = 1000 / 48;
/** Halves the number of pixels, or close to it. */
const STEP = 0.7;
/** Below this many pixels per CSS pixel it would get too blurry. */
const COARSEST = 0.6;
/** Sharper than this costs a lot and shows little. */
const FINEST = 2;
const FRAMES = 45;
/** Loading and other stalls say nothing about drawing speed. */
const STALL = 250;
/** Frames ignored at first and after each change, while things settle. */
const WARM_UP = 60;

/** Lowers the resolution on computers that can't keep up, if that helps. */
export class Resolution {
  private scale = 1;
  private wait = WARM_UP;
  private frames = 0;
  private spent = 0;
  private last = 0;
  private isSettled = false;
  /** How it went before the latest round of lowering, to tell whether it's any use. */
  private before?: { scale: number; average: number; tries: number };

  constructor(private readonly apply: () => void) {}

  get pixelRatio() {
    const sharp = Math.min(window.devicePixelRatio, FINEST);
    return Math.min(sharp, Math.max(COARSEST, sharp * this.scale));
  }

  /** Call in every frame, with the time in milliseconds. */
  update(now: number) {
    const spent = now - this.last;
    this.last = now;
    if (this.isSettled || spent > STALL) return;
    if (this.wait > 0) {
      this.wait--;
      return;
    }
    this.spent += spent;
    if (++this.frames < FRAMES) return;
    const average = this.spent / this.frames;
    this.frames = this.spent = 0;
    this.judge(average);
  }

  private judge(average: number) {
    if (average <= TOO_SLOW) {
      this.before = undefined;
      return;
    }
    if (this.before && average < this.before.average * 0.9) this.before = undefined;
    this.before ??= { scale: this.scale, average, tries: 0 };
    const isCoarsest = this.pixelRatio <= COARSEST;
    // Screens show whole frames only, so one step may not show up in the timing yet.
    if (this.before.tries < 2 && !isCoarsest) {
      this.before.tries++;
      this.change(this.scale * STEP);
      return;
    }
    // Something else is slow, such as the processor or a power saver, so keep it sharp.
    this.isSettled = true;
    if (this.before.tries > 0) this.change(this.before.scale);
  }

  private change(scale: number) {
    this.scale = scale;
    this.wait = WARM_UP / 4;
    this.apply();
  }
}

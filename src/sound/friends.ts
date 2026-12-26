import * as THREE from 'three/webgpu';
import type { Friend, Pose } from '../scene/friend';
import { HIT_SIZE, soundOf } from './hits';
import type { PlayedName } from './sounds';
import type { PlayOptions } from './speaker';

/*
 * What the others are up to, by ear. All of it is worked out from where they say they are
 * and what they hold, by comparing with the frame before. Whatever was missed stays silent:
 * after a gap, we only take note of how things are now.
 */

/** Sounds from friends at once. Steps leave some room for the important things, such as burps. */
const MAX_VOICES = 14;
const MAX_STEP_VOICES = 6;
/** Metres until it can't be heard at all. A good burp owns the clearing. */
const CARRIES = { walk: 9, run: 14, bench: 12, beer: 10, burp: 30, logs: 40 };

/** Metres between footsteps, as for the player. */
const STRIDE = { walk: 0.72, run: 1.15 };
/** Metres between two messages: about 0.25 when walking and 0.5 when running. */
const RUNNING = 0.4;
/** Metres per second. */
const STANDING = 0.4;
/** Nobody's legs are faster, but someone catching up after a hiccup in the connection is. */
const STEP_SECONDS = 0.2;
/** Further than this in one frame isn't walking. */
const MOVED_BY_MAGIC = 2;
/** Low enough for the feet to be on the ground. They glide there a little late. */
const LANDED = 0.06;

const GULP_SECONDS = 0.62;
/** From the last drop until the can is on the staff. */
const TAPE_SECONDS = 0.5;
/** Mouths, above the feet. */
const MOUTH = { standing: 1.5, sitting: 1.1 };

/** They say something every two seconds, so by now they've lost their connection. */
const LOST_SECONDS = 2.5;
/** Without a frame for this long, the tab was hidden, and we missed whatever happened. */
const AWAY_SECONDS = 1;

/** The ones that matter in a tenth of a second. The rest is only noise. */
const MAX_HITS = 8;
/** As `HIT_SIZE`, and how long ago it was. */
const SENT_HIT_SIZE = HIT_SIZE + 1;
/** Older than this, a hit is no longer worth hearing. */
const STALE_SECONDS = 0.3;
/** Watchers see everything this much later, as logs glide from one message to the next. */
const GLIDE_SECONDS = 0.1;

const between = THREE.MathUtils.randFloat;
const seconds = () => performance.now() / 1000;

/** Plays from somewhere, unless it's too far or there's too much going on. */
type PlayAt = (name: PlayedName, at: THREE.Vector3, carries: number, options: PlayOptions) => void;

interface TimedHit {
  time: number;
  /** As from `take_hits`. */
  values: number[];
}

/** Everything heard from friends, and the hits they have to hear from us. */
export class FriendSounds {
  private readonly bodies = new Map<Friend, Body>();
  /** Ours to send, and theirs to play. */
  private sending: TimedHit[] = [];
  private heard: TimedHit[] = [];
  /** The log in someone's hands. Null while we don't know. */
  private carried: number | undefined | null = null;
  /** When each of the sounds that are playing ends, and whether it's a step. */
  private voices: { end: number; isStep: boolean }[] = [];
  private lastUpdate = 0;
  private readonly ears = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  /** Someone came or went while keeping the cooler open, so the lid moves by itself. */
  isLidQuiet = false;

  /** `play` returns how many seconds it takes, or 0 if it doesn't play. */
  constructor(private readonly play: (name: PlayedName, options: PlayOptions) => number) {}

  /** What our own logs hit, for the others. */
  keep(hits: Float32Array) {
    const now = seconds();
    // Nobody may be there to send them to.
    this.sending = this.sending.filter(({ time }) => now - time < STALE_SECONDS);
    for (let i = 0; i < hits.length; i += HIT_SIZE) {
      this.sending.push({ time: now, values: [...hits.subarray(i, i + HIT_SIZE)] });
    }
  }

  /** The loudest since the last call, ready to send. */
  takeHits() {
    const now = seconds();
    const hits = loudest(this.sending.filter(({ time }) => now - time < STALE_SECONDS));
    this.sending = [];
    return hits.flatMap(({ time, values }) => [...values, now - time]);
  }

  /** What came out of a friend's `takeHits`. Waits for the next frame, in case there won't be one for a while. */
  hearHits(sent: readonly number[]) {
    // At the moment when they're seen.
    const seen = seconds() + GLIDE_SECONDS;
    for (let i = 0; i + SENT_HIT_SIZE <= sent.length; i += SENT_HIT_SIZE) {
      const age = THREE.MathUtils.clamp(sent[i + HIT_SIZE], 0, STALE_SECONDS);
      this.heard.push({ time: seen - age, values: sent.slice(i, i + HIT_SIZE) });
    }
  }

  /**
   * Call every frame, after the friends have moved. `isListening` is false while there's no
   * telling what's new. `carried` is the log in somebody else's hands.
   */
  update(delta: number, isListening: boolean, camera: THREE.Camera, friends: Iterable<Friend>, carried?: number, carriedAt?: THREE.Vector3) {
    const now = seconds();
    const isBack = now - this.lastUpdate > AWAY_SECONDS;
    this.lastUpdate = now;
    this.ears.setFromMatrixPosition(camera.matrixWorld);
    const knows = isListening && !isBack;
    this.updateBodies(delta, now, knows, new Set(friends));
    if (!knows) {
      this.carried = null;
      this.heard = [];
      if (!isListening) return;
    }
    if (carried !== undefined && this.carried !== null && carried !== this.carried && carriedAt) {
      this.playAt('scrape', carriedAt, CARRIES.logs, { volume: 0.7, rate: between(0.9, 1.1) });
    }
    this.carried = carried;
    this.playHits(now);
  }

  private updateBodies(delta: number, now: number, knows: boolean, friends: Set<Friend>) {
    this.isLidQuiet = false;
    for (const [friend, body] of this.bodies) {
      if (friends.has(friend)) continue;
      this.isLidQuiet ||= body.hadCoolerOpen;
      this.bodies.delete(friend);
    }
    for (const friend of friends) {
      const { news } = friend;
      // Nobody knows where they are yet.
      if (!news) continue;
      let body = this.bodies.get(friend);
      if (!body) {
        this.bodies.set(friend, (body = new Body()));
        this.isLidQuiet ||= news.hasCoolerOpen;
      }
      if (knows) body.update(delta, now, friend, news, this.playAt);
      else body.catchUp(now, friend, news);
    }
  }

  private playHits(now: number) {
    const hits = loudest(this.heard.filter(({ time }) => now - time < STALE_SECONDS));
    this.heard = [];
    for (const { time, values: [log, x, y, z, speed, onWood] } of hits) {
      const { name, volume, rate } = soundOf(log, speed, onWood > 0);
      this.playAt(name, this.at.set(x, y, z), CARRIES.logs, { volume, rate, delay: Math.max(0, time - now) });
    }
  }

  private readonly playAt: PlayAt = (name, at, carries, options) => {
    const distance = at.distanceTo(this.ears);
    if (distance >= carries) return;
    const now = seconds();
    this.voices = this.voices.filter(({ end }) => end > now);
    const isStep = name === 'walking' || name === 'running';
    const steps = this.voices.filter((voice) => voice.isStep).length;
    if (this.voices.length >= MAX_VOICES || (isStep && steps >= MAX_STEP_VOICES)) return;
    // On top of getting quieter with distance, so that it's gone by then instead of cut off.
    const volume = (options.volume ?? 1) * (1 - (distance / carries) ** 2);
    const length = this.play(name, { ...options, at, volume });
    if (length > 0) this.voices.push({ end: now + length, isStep });
  };
}

/** The feet, mouth and behind of one friend. */
class Body {
  private last!: Pose;
  private lastNews = 0;
  private readonly place = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private speed = 0;
  private walked = 0;
  private sinceStep = 0;
  private isFlying = false;
  private isFalling = false;
  private untilGulp = 0;
  /** Nothing to tape when infinite. */
  private untilTape = Infinity;

  get hadCoolerOpen() {
    return this.last.hasCoolerOpen;
  }

  /** Takes note of how they are, without a sound. */
  catchUp(now: number, friend: Friend, news: Pose) {
    this.last = news;
    this.lastNews = now;
    this.place.copy(friend.position);
    this.speed = 0;
    this.isFlying = news.y > 0;
    this.isFalling = false;
    this.untilGulp = GULP_SECONDS;
    this.untilTape = Infinity;
  }

  update(delta: number, now: number, friend: Friend, news: Pose, play: PlayAt) {
    if (!this.last) {
      this.catchUp(now, friend, news);
      return;
    }
    const { last } = this;
    if (news !== last) {
      if (now - this.lastNews > LOST_SECONDS) {
        this.catchUp(now, friend, news);
        return;
      }
      this.last = news;
      this.lastNews = now;
    }
    this.walk(delta, friend, news, last, play);
    this.drink(delta, now, friend, news, last, play);
    if (news.isSitting && !last.isSitting) {
      this.at.set(news.x, 0.45, news.z);
      play('knock', this.at, CARRIES.bench, { volume: 0.6, rate: 0.6 });
    }
  }

  private walk(delta: number, friend: Friend, news: Pose, last: Pose, play: PlayAt) {
    const { position } = friend;
    const distance = Math.hypot(position.x - this.place.x, position.z - this.place.z);
    this.place.copy(position);
    this.at.set(position.x, 0.05, position.z);

    // Someone who keeps jumping may never be on the ground in what they send.
    const hasBounced = this.isFlying && this.isFalling && news.y > last.y;
    if (news.y !== last.y) this.isFalling = news.y < last.y;
    const hasLanded = this.isFlying && !news.isSitting && (hasBounced || (news.y <= 0 && position.y < LANDED));
    const hasJumped = news.y > 0 && (!this.isFlying || hasBounced);
    this.isFlying = hasJumped || (this.isFlying && !hasLanded && !news.isSitting);
    if (hasLanded) {
      // Both feet, almost together, and heavier than a step.
      for (let foot = 0; foot < 2; foot++) {
        play('running', this.at, CARRIES.run, { volume: 0.75, rate: between(0.75, 0.85), delay: Math.random() * 0.04 });
      }
      this.walked = 0;
    }
    if (hasJumped) play('walking', this.at, CARRIES.run, { volume: 0.6, rate: between(1.1, 1.2) });

    this.sinceStep += delta;
    if (distance > MOVED_BY_MAGIC) this.speed = this.walked = 0;
    // They come in jerks, ten times a second.
    else this.speed = THREE.MathUtils.damp(this.speed, delta > 0 ? distance / delta : 0, 10, delta);
    if (this.isFlying || distance > MOVED_BY_MAGIC) return;
    if (news.isSitting || this.speed < STANDING) {
      // The next step is heard as soon as it's taken.
      this.walked = STRIDE.walk * 0.7;
      return;
    }
    this.walked += distance;
    const { last: moved, before } = friend.moved;
    // They set off or stopped somewhere between two messages, so one of them alone says little.
    if (before === 0) return;
    const isRunning = Math.max(moved, before) > RUNNING;
    if (this.walked < (isRunning ? STRIDE.run : STRIDE.walk) || this.sinceStep < STEP_SECONDS) return;
    this.walked = this.sinceStep = 0;
    play(isRunning ? 'running' : 'walking', this.at, isRunning ? CARRIES.run : CARRIES.walk, {
      volume: (isRunning ? 0.7 : 0.45) * between(0.85, 1.15),
      rate: between(0.92, 1.08),
    });
  }

  private drink(delta: number, now: number, friend: Friend, news: Pose, last: Pose, play: PlayAt) {
    const { position } = friend;
    const mouth = position.y + (news.isSitting ? MOUTH.sitting : MOUTH.standing);
    this.at.set(position.x, mouth, position.z);
    // However many we missed, one burp says it all.
    if (news.cans > last.cans) {
      play('burp', this.at, CARRIES.burp, { volume: 0.9, rate: between(0.85, 1.1), delay: 0.2 });
      this.untilTape = TAPE_SECONDS;
    } else if (news.cans < last.cans) {
      this.untilTape = Infinity;
    }
    this.untilTape -= delta;
    if (this.untilTape <= 0) {
      this.untilTape = Infinity;
      play('emptyCan', this.at, CARRIES.beer, { volume: 0.3 });
      play('tape', this.at, CARRIES.beer, { volume: 0.55, rate: between(0.93, 1.07), delay: 0.08 });
    }

    const isNewBeer = !last.isOpen || news.cans > last.cans || news.beer !== last.beer;
    if (news.isOpen && isNewBeer) {
      play('canOpening', this.at, CARRIES.beer, { volume: 1.6 });
      this.untilGulp = 0;
    }
    // Someone who lost their connection in the middle of a beer doesn't drink forever.
    if (!news.isDrinking || now - this.lastNews > LOST_SECONDS) return;
    this.untilGulp -= delta;
    if (this.untilGulp > 0) return;
    this.untilGulp = GULP_SECONDS;
    play('gulp', this.at, CARRIES.beer, { volume: 0.6, rate: between(0.92, 1.08) });
  }
}

const loudest = (hits: TimedHit[]) =>
  hits.length <= MAX_HITS ? hits : hits.sort((a, b) => b.values[4] - a.values[4]).slice(0, MAX_HITS);

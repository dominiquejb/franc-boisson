import * as THREE from 'three/webgpu';
import type { Game } from './wasm/game';
import { Phase } from './hud';
import { glowOf, TOO_DRUNK_TO_RUN, troubleOf } from './drunkenness';
import { settings } from './settings';
import type { Benches } from './benches';
import type { Cooler } from './scene/cooler';
import type { Logs } from './scene/logs';

const EYE_HEIGHT = { standing: 1.6, sitting: 1.2 };
/** How quickly the player gets on and off a bench, per second. */
const SIT_SPEED = 8;
/** Looking at the tower from there. */
const BENCH_PITCH = -0.2;
const WALK_SPEED = 2.4;
const RUN_SPEED = 5;
/** Upwards, in metres per second. Enough to clear about half a metre. */
const JUMP_SPEED = 3.2;
const GRAVITY = 9.8;
const LOOK_SPEED = 0.0022;
const TURN_SPEED = 0.008;
const MAX_PITCH = 1.45;
/** Without mouse lock, resting the pointer this close to an edge keeps turning. */
const EDGE = 0.12;
const EDGE_SPEED = 2.2;
/** Radians a player has to turn a log before they've got the idea. */
const LEARNED_TURN = 1;
const LEARNED_KEY = 'learned-turning';
/** A lock lost sooner than this was refused, not released by the player. */
const LOCK_GRACE_MS = 500;
/** Esc within this long of pausing is still the press that paused. */
const ESC_GRACE_MS = 200;
const HOLD_DISTANCE = { min: 0.55, start: 1.2, max: 2.2 };

/** How far the view and the feet stray when fully drunk, in radians. */
const MAX_SWAY = { yaw: 0.11, pitch: 0.06, roll: 0.1 };
const MAX_STAGGER = 0.9;
/** A sober player's hands aren't quite steady. In metres and radians. */
const TREMOR = { move: 0.009, turn: 0.025 };

/** Slow and never quite the same, from -1 to 1. */
const sway = (t: number) => (Math.sin(t * 0.9) + 0.6 * Math.sin(t * 1.63 + 1)) / 1.6;

/** Movement by physical key, so it works on any keyboard layout. */
const KEYS: Record<string, [x: number, z: number]> = {
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

const RUN_KEYS = ['ShiftLeft', 'ShiftRight'];
const JUMP_KEY = 'Space';
const SIT_KEY = 'KeyE';

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

/** First-person movement, and picking up, turning and letting go of logs. */
export class Controls {
  private yaw = 0;
  private pitch = -0.35;
  private playing = false;
  private hasStarted = false;
  private pausedAt = -Infinity;
  private lockedAt = -Infinity;
  private wasLocked = false;
  private isLocking = false;
  /** Pointer position across the window, from -1 to 1. */
  private readonly pointer = new THREE.Vector2();
  private readonly keys = new Set<string>();
  private turning = false;
  private drinking = false;
  /** Radians of log turned so far, until there's no more to learn. */
  private practice = localStorage.getItem(LEARNED_KEY) ? LEARNED_TURN : 0;
  /** Height of the player's feet, and how fast they are rising. */
  private height = 0;
  private rising = 0;
  private holdDistance = HOLD_DISTANCE.start;
  /** Orientation of the held log relative to where the player faces. */
  private readonly heldTurn = new THREE.Quaternion();
  private readonly facing = new THREE.Quaternion();
  private readonly step = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly spin = new THREE.Quaternion();
  /** Follows the simulation's, without jumps. */
  private drunk = 0;
  private swaying = 0;
  private eyes = EYE_HEIGHT.standing;
  /** What's left of the way onto or off a bench, and of the turn towards the fire. */
  private readonly slide = new THREE.Vector3();
  private turnLeft = 0;
  private tiltLeft = 0;
  private readonly shake = new THREE.Quaternion();
  private readonly shakeAxis = new THREE.Vector3(1, 0.4, 1).normalize();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly game: Game,
    private readonly logs: Logs,
    private readonly cooler: Cooler,
    private readonly benches: Benches,
    private readonly onRestart: () => void,
  ) {
    camera.rotation.order = 'YXZ';
    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    document.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onLockChange);
    window.addEventListener('blur', this.pause);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
  }

  get active() {
    return this.playing;
  }

  /** Off the ground, after a jump. */
  get isAirborne() {
    return this.height > 0;
  }

  /** Metres off the ground. */
  get jumpHeight() {
    return this.height;
  }

  /** Holding the button for it. Logs take both hands. */
  get wantsToDrink() {
    return this.playing && this.drinking && this.game.held_log() === undefined;
  }

  /** From 0, sober, to 1. */
  get drunkenness() {
    return this.drunk;
  }

  /** Trying to run without the legs for it. */
  get isTooDrunkToRun() {
    return this.playing && this.drunk > TOO_DRUNK_TO_RUN && this.wantsToRun;
  }

  private get wantsToRun() {
    return RUN_KEYS.some((key) => this.keys.has(key));
  }

  /** Holding a log without ever having turned one, which nobody guesses is possible. */
  get needsTurningTip() {
    return this.playing && this.practice < LEARNED_TURN && this.game.held_log() !== undefined;
  }

  private get locked() {
    return document.pointerLockElement === this.canvas;
  }

  /** Starts or resumes playing. Has to come from a click or key press, to lock the mouse. */
  start() {
    this.playing = this.hasStarted = true;
    this.canvas.style.cursor = 'none';
    void this.lock();
  }

  /** Call before advancing the simulation. */
  update(delta: number) {
    if (this.playing && !this.locked && !this.turning) this.turnAtEdges(delta);
    this.settle(delta);
    this.drunk = THREE.MathUtils.damp(this.drunk, this.game.drunkenness(), 3, delta);
    if (this.playing) this.swaying += delta;
    const trouble = troubleOf(this.drunk);
    this.facing.setFromAxisAngle(UP, this.yaw);
    this.step.set(0, 0, 0);
    for (const key of this.keys) {
      if (!(key in KEYS)) continue;
      const [x, z] = KEYS[key];
      this.step.x += x;
      this.step.z += z;
    }
    if (this.step.lengthSq() > 0) {
      const canRun = this.drunk <= TOO_DRUNK_TO_RUN;
      const speed = this.wantsToRun && canRun ? RUN_SPEED : WALK_SPEED;
      this.step.normalize().multiplyScalar(speed * delta).applyQuaternion(this.facing);
      // Not quite where they meant to go.
      this.step.applyAxisAngle(UP, MAX_STAGGER * trouble * sway(this.swaying * 1.6));
      this.game.walk(this.step.x, this.step.z);
    }

    this.jump(delta);
    this.camera.position.set(this.game.player_x(), this.eyes + this.height, this.game.player_z()).add(this.slide);
    const { drunkEffects } = settings.values;
    // Some of it always stays, or it would be cheating.
    const drift = trouble * (0.4 + 0.6 * drunkEffects);
    this.camera.rotation.set(
      this.pitch + MAX_SWAY.pitch * drift * sway(this.swaying + 40),
      this.yaw + MAX_SWAY.yaw * drift * sway(this.swaying),
      MAX_SWAY.roll * trouble * drunkEffects * sway(this.swaying * 0.8 + 80),
    );
    this.camera.updateMatrixWorld();
    this.camera.getWorldDirection(this.look);

    const held = this.game.held_log();
    if (held !== undefined) {
      const target = this.look.multiplyScalar(this.holdDistance).add(this.camera.position);
      const turn = this.spin.multiplyQuaternions(this.facing, this.heldTurn);
      // Beer calms the hands, up to a point.
      const tremor = 1 - glowOf(this.drunk);
      const t = this.swaying * 5;
      target.x += TREMOR.move * tremor * sway(t);
      target.y += TREMOR.move * tremor * sway(t * 1.2 + 30);
      target.z += TREMOR.move * tremor * sway(t * 0.9 + 60);
      turn.premultiply(this.shake.setFromAxisAngle(this.shakeAxis, TREMOR.turn * tremor * sway(t * 0.8 + 90)));
      this.game.move_held(target.x, target.y, target.z, turn.x, turn.y, turn.z, turn.w);
    }
    this.logs.highlight(held === undefined && this.playing ? this.pick() : undefined);
  }

  /** Only lifts the view. Obstacles still block the player in the air. */
  private jump(delta: number) {
    if (this.height === 0 && this.keys.has(JUMP_KEY) && this.game.spot() === undefined) this.rising = JUMP_SPEED;
    this.height += this.rising * delta - (GRAVITY * delta ** 2) / 2;
    this.rising -= GRAVITY * delta;
    if (this.height <= 0) this.height = this.rising = 0;
  }

  /** Down onto a bench, or up again. */
  private toggleSitting() {
    const { game } = this;
    const isSitting = game.spot() !== undefined;
    const spot = isSitting ? undefined : this.benches.nearest;
    if (game.held_log() !== undefined || (!isSitting && spot === undefined)) return;
    this.slide.add(new THREE.Vector3(game.player_x(), 0, game.player_z()));
    if (spot === undefined) game.stand_up();
    else game.sit_down(spot);
    this.slide.sub(new THREE.Vector3(game.player_x(), 0, game.player_z()));
    if (spot === undefined) return;
    this.height = this.rising = 0;
    const turn = Math.atan2(game.player_x(), game.player_z()) - this.yaw;
    this.turnLeft = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.tiltLeft = BENCH_PITCH - this.pitch;
  }

  private settle(delta: number) {
    const share = 1 - Math.exp(-SIT_SPEED * delta);
    const eyes = this.game.spot() === undefined ? EYE_HEIGHT.standing : EYE_HEIGHT.sitting;
    this.eyes += (eyes - this.eyes) * share;
    this.slide.multiplyScalar(1 - share);
    this.yaw += this.turnLeft * share;
    this.turnLeft *= 1 - share;
    this.tilt(this.tiltLeft * share);
    this.tiltLeft *= 1 - share;
  }

  private turnAtEdges(delta: number) {
    const push = (at: number) => Math.sign(at) * Math.max(0, (Math.abs(at) - (1 - EDGE)) / EDGE);
    this.yaw -= push(this.pointer.x) * EDGE_SPEED * delta;
    this.tilt(-push(this.pointer.y) * EDGE_SPEED * delta);
  }

  private tilt(angle: number) {
    this.pitch = THREE.MathUtils.clamp(this.pitch + angle, -MAX_PITCH, MAX_PITCH);
  }

  private pick() {
    const { x, y, z } = this.camera.position;
    this.camera.getWorldDirection(this.look);
    return this.game.pick(x, y, z, this.look.x, this.look.y, this.look.z);
  }

  private readonly onMouseDown = (event: MouseEvent) => {
    if (!this.playing) {
      this.start();
      return;
    }
    this.retryLock();
    if (event.button === 2) {
      if (this.game.held_log() !== undefined) this.turning = true;
      else this.drinking = true;
    }
    if (event.button !== 0) return;

    if (this.game.held_log() !== undefined) {
      this.game.release();
      return;
    }
    if (this.cooler.use()) return;
    const log = this.pick();
    if (log === undefined) return;
    this.game.grab(log);
    this.holdDistance = HOLD_DISTANCE.start;
    this.facing.setFromAxisAngle(UP, this.yaw);
    this.heldTurn.copy(this.facing).invert().multiply(this.logs.poseOf(log).quaternion);
  };

  private async lock() {
    if (this.isLocking) return;
    this.isLocking = true;
    try {
      await this.canvas.requestPointerLock();
    } catch {
      // Refused, as embedded browsers do. The mouse still works without it.
    } finally {
      this.isLocking = false;
    }
  }

  /** Browsers don't let Esc take the mouse, but the next key or click may. */
  private retryLock() {
    if (!this.locked) void this.lock();
  }

  private readonly onMouseUp = (event: MouseEvent) => {
    if (event.button === 2) this.turning = this.drinking = false;
  };

  private readonly onMouseMove = (event: MouseEvent) => {
    this.pointer.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      (event.clientY / window.innerHeight) * 2 - 1,
    );
    if (!this.playing) return;
    const { mouseSpeed, invertY } = settings.values;
    const x = event.movementX * mouseSpeed;
    const y = event.movementY * mouseSpeed;
    if (this.turning && this.game.held_log() !== undefined) {
      this.heldTurn
        .premultiply(this.spin.setFromAxisAngle(UP, x * TURN_SPEED))
        .premultiply(this.spin.setFromAxisAngle(RIGHT, y * TURN_SPEED))
        .normalize();
      this.practiseTurning(Math.hypot(x, y) * TURN_SPEED);
      return;
    }
    this.yaw -= x * LOOK_SPEED;
    this.tilt((invertY ? y : -y) * LOOK_SPEED);
  };

  private practiseTurning(angle: number) {
    if (this.practice >= LEARNED_TURN) return;
    this.practice += angle;
    if (this.practice >= LEARNED_TURN) localStorage.setItem(LEARNED_KEY, 'true');
  }

  private readonly onWheel = (event: WheelEvent) => {
    event.preventDefault();
    this.holdDistance = THREE.MathUtils.clamp(
      this.holdDistance - event.deltaY * 0.001,
      HOLD_DISTANCE.min,
      HOLD_DISTANCE.max,
    );
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey) return;
    // Works while paused too, as the screen says so either way.
    if (event.code === 'KeyR' && this.game.phase() === Phase.Collapsed) {
      this.onRestart();
      if (!this.playing) this.start();
      return;
    }
    if (event.code === 'Escape' && !event.repeat) {
      if (this.playing) this.pause();
      else if (this.hasStarted && performance.now() - this.pausedAt > ESC_GRACE_MS) this.start();
      return;
    }
    if (!this.playing) return;
    if (!event.repeat) this.retryLock();
    if (event.code === SIT_KEY && !event.repeat) this.toggleSitting();
    if (event.code in KEYS || event.code === JUMP_KEY || RUN_KEYS.includes(event.code)) {
      event.preventDefault();
      this.keys.add(event.code);
    }
  };

  private readonly onLockChange = () => {
    if (this.locked) this.lockedAt = performance.now();
    else if (this.wasLocked && performance.now() - this.lockedAt > LOCK_GRACE_MS) this.pause();
    this.wasLocked = this.locked;
  };

  private readonly pause = () => {
    if (this.playing) this.pausedAt = performance.now();
    this.playing = false;
    this.canvas.style.cursor = '';
    // Their release may go elsewhere, which would leave them stuck.
    this.keys.clear();
    this.turning = this.drinking = false;
  };
}

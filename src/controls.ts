import * as THREE from 'three/webgpu';
import type { Game } from './wasm/game';
import type { Logs } from './scene/logs';

const MAX_YAW = 1.9;
const PITCH = { min: -0.95, max: 0.7 };
const HOLD_DISTANCE = { min: 0.7, max: 5 };

/**
 * Seated player: drag a log to carry it, drag anything else to look around,
 * scroll to push a held log away or pull it closer.
 */
export class Controls {
  private yaw = 0;
  private pitch = -0.08;
  private pointerId: number | undefined;
  private held: number | undefined;
  private holdDistance = 0;
  private readonly pointer = new THREE.Vector2(2, 2);
  private readonly raycaster = new THREE.Raycaster();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly game: Game,
    private readonly logs: Logs,
  ) {
    camera.rotation.order = 'YXZ';
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  /** Call before advancing the simulation. */
  update() {
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.camera.updateMatrixWorld();
    if (this.held !== undefined) {
      const { origin, direction } = this.aim();
      const target = direction.multiplyScalar(this.holdDistance).add(origin);
      this.game.move_held(target.x, target.y, target.z);
      return;
    }
    const hovered = this.pointerId === undefined ? this.pick() : undefined;
    this.logs.highlight(hovered);
    this.canvas.style.cursor =
      this.pointerId !== undefined ? 'grabbing' : hovered !== undefined ? 'grab' : 'default';
  }

  private aim() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.ray;
  }

  private pick() {
    const { origin: o, direction: d } = this.aim();
    return this.game.pick(o.x, o.y, o.z, d.x, d.y, d.z);
  }

  private track(event: PointerEvent) {
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - left) / width) * 2 - 1,
      1 - ((event.clientY - top) / height) * 2,
    );
  }

  private readonly onDown = (event: PointerEvent) => {
    if (this.pointerId !== undefined || event.button !== 0) return;
    this.pointerId = event.pointerId;
    this.canvas.setPointerCapture(event.pointerId);
    this.track(event);
    this.held = this.pick();
    if (this.held !== undefined) {
      this.game.grab(this.held);
      this.logs.highlight(this.held);
      this.canvas.style.cursor = 'grabbing';
      this.holdDistance = this.camera.position.distanceTo(this.logs.children[this.held].position);
    }
  };

  private readonly onMove = (event: PointerEvent) => {
    if (this.pointerId !== undefined && event.pointerId !== this.pointerId) return;
    this.track(event);
    if (this.pointerId === undefined || this.held !== undefined) return;
    // Look by dragging the world, as on a touch screen.
    const scale = THREE.MathUtils.degToRad(this.camera.fov) / this.canvas.clientHeight;
    this.yaw = THREE.MathUtils.clamp(this.yaw + event.movementX * scale, -MAX_YAW, MAX_YAW);
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + event.movementY * scale,
      PITCH.min,
      PITCH.max,
    );
  };

  private readonly onUp = (event: PointerEvent) => {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = undefined;
    if (this.held !== undefined) this.game.release();
    this.held = undefined;
  };

  private readonly onWheel = (event: WheelEvent) => {
    event.preventDefault();
    this.holdDistance = THREE.MathUtils.clamp(
      this.holdDistance - event.deltaY * 0.002,
      HOLD_DISTANCE.min,
      HOLD_DISTANCE.max,
    );
  };
}

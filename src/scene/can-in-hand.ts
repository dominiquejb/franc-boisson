import * as THREE from 'three/webgpu';
import { BEERS } from '../beers';
import { CAN_HEIGHT, createCans } from './cans';
import { seededRandom } from './random';

/** Poses in front of the camera. Turned so that the hole ends up at the player's lips. */
const REST = { at: new THREE.Vector3(-0.3, -0.2, -0.52), tilt: 0.12 };
const MOUTH = { at: new THREE.Vector3(-0.015, -0.1, -0.21), tilt: 1.15 };
/** The emptier, the further it has to tip. */
const LAST_DROP_TILT = 0.75;
/** Over to the staff in the other hand, once empty. */
const STAFF = { at: new THREE.Vector3(0.36, -0.02, -0.72), tilt: -0.3 };
const HANDOVER_SECONDS = 0.45;

/** The can the player holds, in the left hand as the right one is for logs. Goes on the camera. */
export class CanInHand extends THREE.Group {
  private readonly parts = createCans([new THREE.Matrix4()], seededRandom(1), {
    isEmpty: true, shine: 0.7, isCloseUp: true,
  });
  private readonly tint = new THREE.Color();
  /** 0 at rest, 1 at the mouth. */
  private raised = 0;
  /** Comes up from below when it's taken. */
  private lowered = 1;
  private handover = 0;

  private onArrival?: () => void;

  constructor() {
    super();
    const can = new THREE.Group();
    // Turns about its middle.
    can.position.y = -CAN_HEIGHT / 2;
    for (const part of this.parts) {
      part.frustumCulled = false;
      can.add(part);
    }
    this.add(can);
    this.visible = false;
  }

  take(kind: number) {
    this.onArrival?.();
    this.onArrival = undefined;
    const [, label] = this.parts;
    label.setColorAt(0, this.tint.setHex(BEERS[kind].color));
    label.instanceColor!.needsUpdate = true;
    this.raised = 0;
    this.lowered = 1;
  }

  /** Brings the empty to the staff. Calls back once it's there. */
  handOver(onArrival: () => void) {
    this.handover = 0;
    this.onArrival = onArrival;
  }

  /** `left` is how full it is, if there is one. */
  update(delta: number, left: number | undefined, isOpen: boolean, isDrinking: boolean) {
    const isEmpty = left === undefined && this.onArrival !== undefined;
    this.visible = left !== undefined || isEmpty;
    if (!this.visible) return;
    this.parts[2].visible = isOpen || isEmpty;
    if (isEmpty) {
      this.handover += delta;
      const progress = THREE.MathUtils.smoothstep(this.handover, 0, HANDOVER_SECONDS);
      this.position.lerpVectors(MOUTH.at, STAFF.at, progress);
      this.rotation.x = THREE.MathUtils.lerp(MOUTH.tilt + LAST_DROP_TILT, STAFF.tilt, progress);
      if (this.handover < HANDOVER_SECONDS) return;
      this.visible = false;
      this.onArrival!();
      this.onArrival = undefined;
      return;
    }
    this.raised = THREE.MathUtils.damp(this.raised, isDrinking ? 1 : 0, 9, delta);
    this.lowered = THREE.MathUtils.damp(this.lowered, 0, 8, delta);
    this.position.lerpVectors(REST.at, MOUTH.at, this.raised);
    this.position.y -= 0.3 * this.lowered;
    const tilt = MOUTH.tilt + LAST_DROP_TILT * (1 - left!);
    this.rotation.set(THREE.MathUtils.lerp(REST.tilt, tilt, this.raised), Math.PI, 0.1 * (1 - this.raised));
  }
}

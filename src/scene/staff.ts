import * as THREE from 'three/webgpu';
import { BEERS } from '../beers';
import { CAN_HEIGHT, CAN_RADIUS, createCans } from './cans';
import { seededRandom } from './random';

/** As many as there are in the cooler. */
export const MAX_CANS = 70;
/** How crooked each joint is, in radians. Nobody tapes straight in this state. */
const CROOKED = 0.035;
export const TAPE_HEIGHT = 0.034;

/** Where the hand holds it, in front of the camera, and how it leans: away and inwards. */
const HELD = { at: new THREE.Vector3(0.42, -0.24, -0.72), lean: new THREE.Euler(-0.3, 0, 0.12) };
/** Under the arm, as a log takes both hands. */
const TUCKED = { at: new THREE.Vector3(0.62, -0.5, -0.62), lean: new THREE.Euler(-1.05, 0, -0.35) };
/** Part of the staff that's below the hand, and the most that fits above the ground. */
export const BELOW = 0.4;
export const MAX_BELOW = 1.05;

/** Where every can and every strip of tape goes, along the staff. */
export function placeCans() {
  const random = seededRandom(31);
  const can = new THREE.Matrix4();
  const joint = new THREE.Matrix4();
  const places: THREE.Matrix4[] = [];
  const joints: THREE.Matrix4[] = [];
  for (let i = 0; i < MAX_CANS; i++) {
    joints.push(can.clone());
    // Turned about its own axis, for the tab, which doesn't carry over to the next.
    places.push(can.clone().multiply(joint.makeRotationY(random(0, Math.PI * 2))));
    can.multiply(joint.makeTranslation(0, CAN_HEIGHT, 0));
    can.multiply(joint.makeRotationX(random(-CROOKED, CROOKED)));
    can.multiply(joint.makeRotationZ(random(-CROOKED, CROOKED)));
  }
  return { places, joints, random };
}

/** The wizard staff: every beer so far, duct-taped together. Goes on the camera, in the right hand. */
export class Staff extends THREE.Group {
  private readonly shaft = new THREE.Group();
  private readonly cans: THREE.InstancedMesh[];
  private readonly tape: THREE.InstancedMesh;
  private readonly tint = new THREE.Color();
  private readonly held = new THREE.Quaternion().setFromEuler(HELD.lean);
  private readonly tucked = new THREE.Quaternion().setFromEuler(TUCKED.lean);
  private length = 0;
  private tuck = 0;
  /** Jumps up when a can is added, then settles. */
  private bump = 0;

  constructor() {
    super();
    const { places, joints, random } = placeCans();
    this.cans = createCans(places, random, { isEmpty: true, shine: 0.7, isCloseUp: true });
    this.tape = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(CAN_RADIUS + 0.002, CAN_RADIUS + 0.002, TAPE_HEIGHT, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.5, metalness: 0.35, flatShading: true }),
      MAX_CANS,
    );
    joints.forEach((place, i) => this.tape.setMatrixAt(i, place));
    for (const part of [...this.cans, this.tape]) {
      part.frustumCulled = false;
      this.shaft.add(part);
    }
    this.add(this.shaft);
    this.reset();
  }

  /** Tapes another empty to the end. */
  extend(kind: number) {
    if (this.length >= MAX_CANS) return;
    const [, labels] = this.cans;
    labels.setColorAt(this.length, this.tint.setHex(BEERS[kind].color));
    labels.instanceColor!.needsUpdate = true;
    this.setCount(this.length + 1);
    this.bump = 1;
  }

  /** Empty-handed again, for a new game. */
  reset() {
    this.setCount(0);
    this.shaft.position.y = 0;
  }

  update(delta: number, hasLog: boolean) {
    if (!this.visible) return;
    const { damp } = THREE.MathUtils;
    this.tuck = damp(this.tuck, hasLog ? 1 : 0, 8, delta);
    this.bump = damp(this.bump, 0, 6, delta);
    const below = Math.min(this.length * CAN_HEIGHT * BELOW, MAX_BELOW);
    this.shaft.position.y = damp(this.shaft.position.y, -below, 6, delta);
    this.position.lerpVectors(HELD.at, TUCKED.at, this.tuck);
    this.position.y += 0.07 * this.bump;
    this.quaternion.slerpQuaternions(this.held, this.tucked, this.tuck);
  }

  private setCount(count: number) {
    this.length = count;
    this.visible = count > 0;
    for (const part of this.cans) part.count = count;
    // One can has nothing to be taped to.
    this.tape.count = count;
    this.tape.visible = count > 1;
  }
}

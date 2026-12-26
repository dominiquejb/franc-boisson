import * as THREE from 'three/webgpu';
import { Character } from '../characters/character';
import { lookOf } from '../characters/named';
import type { Person } from '../net/protocol';
import { GONE_LENGTH } from './cooler';

/** What the others send about themselves, some ten times a second. */
export interface Pose {
  x: number;
  /** How high they've jumped. */
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  drunkenness: number;
  /** Empties on their staff. */
  cans: number;
  /** The kind of beer in their hand, or -1. */
  beer: number;
  isDrinking: boolean;
  /** Whether they keep the cooler open. */
  hasCoolerOpen: boolean;
  /** On a bench. */
  isSitting: boolean;
  /** Every can they know is gone from it, as in `Cooler.gone`. */
  gone: number[];
}

const LENGTH = 11 + GONE_LENGTH;

export const packPose = (pose: Pose) =>
  new Float32Array([
    pose.x, pose.y, pose.z, pose.yaw, pose.pitch, pose.drunkenness, pose.cans, pose.beer,
    Number(pose.isDrinking), Number(pose.hasCoolerOpen), Number(pose.isSitting), ...pose.gone,
  ]);

export function unpackPose(values: Float32Array): Pose | undefined {
  if (values.length < LENGTH || !values.every(Number.isFinite)) return;
  const [x, y, z, yaw, pitch, drunkenness, cans, beer, isDrinking, hasCoolerOpen, isSitting, ...gone] = values;
  return {
    x, y, z, yaw, pitch, drunkenness, beer, gone,
    cans: THREE.MathUtils.clamp(Math.floor(cans), 0, 70),
    isDrinking: isDrinking > 0,
    hasCoolerOpen: hasCoolerOpen > 0,
    isSitting: isSitting > 0,
  };
}

/** How quickly they catch up with where they said they are, per second. */
const CATCH_UP = 11;
/** Further than anyone runs between two messages, so they came back from somewhere. */
const TELEPORT = 3;
const LOOK_DISTANCE = 6;
const EYES = 1.25;
/** Closer than this, you'd be looking around inside their head. */
const INSIDE = 0.5;

/** Another player, with their name over their head. */
export class Friend extends THREE.Group {
  private readonly body: Character;
  private readonly tag: THREE.Sprite;
  private pose?: Pose;
  private yaw = 0;
  private readonly before = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  constructor({ name, look }: Person) {
    super();
    this.body = new Character(lookOf(name, look));
    this.tag = createTag(name);
    this.tag.position.y = 2.2;
    this.add(this.body, this.tag);
    // Until we know where they are.
    this.visible = false;
  }

  get hasCoolerOpen() {
    return this.pose?.hasCoolerOpen ?? false;
  }

  /** Where they're sitting, if they are. */
  get seat() {
    return this.pose?.isSitting ? this.at : undefined;
  }

  hear(pose: Pose) {
    this.pose = pose;
    this.at.set(pose.x, pose.y, pose.z);
    if (this.visible && this.position.distanceTo(this.at) < TELEPORT) return;
    this.position.copy(this.at);
    this.yaw = pose.yaw;
    this.visible = true;
  }

  /** `carried` is the log in their hands. */
  update(delta: number, camera: THREE.Camera, carried?: THREE.Object3D) {
    const { pose, body } = this;
    if (!pose || delta <= 0) return;
    const share = 1 - Math.exp(-CATCH_UP * delta);
    this.before.copy(this.position);
    this.position.lerp(this.at, share);
    this.yaw += Math.atan2(Math.sin(pose.yaw - this.yaw), Math.cos(pose.yaw - this.yaw)) * share;
    // Characters face +Z, cameras -Z.
    body.rotation.y = this.yaw + Math.PI;
    body.velocity.copy(this.position).sub(this.before).divideScalar(delta);
    body.lookAtPoint.set(
      this.position.x - Math.sin(this.yaw) * LOOK_DISTANCE,
      this.position.y + EYES + Math.tan(THREE.MathUtils.clamp(pose.pitch, -1.2, 1.2)) * LOOK_DISTANCE,
      this.position.z - Math.cos(this.yaw) * LOOK_DISTANCE,
    );
    body.drunkenness = pose.drunkenness;
    body.isSitting = pose.isSitting;
    body.setStaff(pose.cans);
    body.setBeer(pose.beer, pose.isDrinking);
    const { x, z } = camera.position;
    body.visible = this.tag.visible = Math.hypot(this.position.x - x, this.position.z - z) > INSIDE;
    this.updateMatrixWorld();
    body.carried = carried;
    body.update(delta);
  }

  dispose() {
    this.removeFromParent();
    this.body.dispose();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
  }
}

function createTag(name: string) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 96 });
  const context = canvas.getContext('2d')!;
  context.font = '700 56px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineWidth = 12;
  context.lineJoin = 'round';
  context.strokeStyle = '#0b0d14';
  context.fillStyle = '#ffe9bf';
  context.strokeText(name, 256, 50, 490);
  context.fillText(name, 256, 50, 490);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
  tag.scale.set(1.28, 0.24, 1);
  return tag;
}

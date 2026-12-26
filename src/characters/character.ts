import * as THREE from 'three/webgpu';
import { BEERS } from '../beers';
import { createCans } from '../scene/cans';
import { mergeFixed } from '../scene/merge';
import { seededRandom } from '../scene/random';
import { Staff } from '../scene/staff';
import { Head } from './head';
import type { Look } from './looks';
import { expressionAt } from './stages';
import { Tube } from './tube';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;

const NECK = 0.84;
const HIP = 0.36;
const LIMB_STEPS = 8;
/** Never along an arm or a leg. */
const SIDEWAYS = new THREE.Vector3(0.6, 0, 0.8);
/** Seconds from nodding off to waking up with a start. */
const NAP = 6.5;

const flat = (hex: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color: hex, roughness, flatShading: true });

/**
 * A player as the others see them. Stands on its origin and faces +Z. Everything about how
 * they move comes from how drunk they are.
 */
export class Character extends THREE.Group {
  /** From 0, sober, to 1. */
  drunkenness = 0;
  /** How loud they're talking right now, from 0 to 1. */
  voice = 0;
  /** What they look at, in the world. */
  readonly lookAtPoint = new THREE.Vector3(0, 1.3, 5);
  /** How they're moving through the world, in metres per second. The caller moves them. */
  readonly velocity = new THREE.Vector3();
  /** Something held with both hands, wherever that is. Arms stretch. */
  carried?: THREE.Object3D;

  private readonly body = new THREE.Group();
  private readonly shirt = new THREE.Group();
  private readonly head: Head;
  private readonly arms: Tube[];
  private readonly legs: Tube[];
  private readonly hands: THREE.Mesh[];
  private readonly can = new THREE.Group();
  private readonly staff = new Staff();
  private readonly points = Array.from({ length: LIMB_STEPS }, () => new THREE.Vector3());
  private readonly random: ReturnType<typeof seededRandom>;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly knee = new THREE.Vector3();
  private time: number;
  private shown = 0;
  private cans = 0;
  /** The head is a weight on a spring, and the spring gets worse with every beer. */
  private readonly roll = { at: 0, speed: 0 };
  private readonly nod = { at: 0, speed: 0 };
  private hiccup = 0;
  private untilHiccup = 4;
  private untilBlink = 2;
  private blinking = 0;
  private napping = 0;
  private readonly boots: THREE.Group[] = [];
  /** Where in a stride they are, and how big it is. */
  private stride = 0;
  private pace = 0;
  private readonly heading = new THREE.Vector3();
  private readonly turned = new THREE.Quaternion();
  private beer = -1;
  private hasBeer = true;
  private isDrinking = false;
  private readonly labels: THREE.InstancedMesh;
  private readonly tint = new THREE.Color();

  constructor(look: Look) {
    super();
    this.random = seededRandom(look.seed + 97);
    // So a row of them doesn't sway like a choir.
    this.time = this.random(0, 40);
    this.head = new Head(look);
    this.head.position.y = NECK;

    const skin = flat(look.skin, 0.75);
    const lathe = (points: number[][], material: THREE.Material) =>
      new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 14), material);
    const cloth = new THREE.MeshStandardMaterial({ map: createPlaid(look.shirt), roughness: 0.95, flatShading: true });
    // From the neck down, so that it rides up from the bottom.
    const top = lathe([[0.222, -0.46], [0.232, -0.38], [0.222, -0.28], [0.188, -0.17], [0.14, -0.07], [0.1, -0.01], [0, 0.02]], cloth);
    this.shirt.add(top);
    this.shirt.position.y = NECK;
    const denim = flat(0x2c4468);
    const jeans = lathe([[0, 0.29], [0.12, 0.3], [0.19, 0.36], [0.212, 0.42], [0.205, 0.44]], denim);
    const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(0.205, 3).scale(0.95, 0.78, 0.99), skin);
    belly.position.set(0, 0.49, 0.012);
    const button = new THREE.Mesh(new THREE.CircleGeometry(0.012, 6), flat(0x5a2a1a));
    button.position.set(0, 0.465, 0.214);
    const belt = lathe([[0.2, 0.405], [0.218, 0.405], [0.218, 0.435], [0.2, 0.435]], flat(0x2a1a10));
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.042, 0.02), new THREE.MeshStandardMaterial({ color: 0xd8a93a, metalness: 0.6, roughness: 0.35 }));
    buckle.position.set(0, 0.412, 0.23);
    this.body.add(this.shirt, jeans, belly, button, belt, buckle, this.head);

    const sleeve = flat(new THREE.Color(look.shirt).multiplyScalar(0.8).getHex(), 0.95);
    this.arms = [0, 1].map(() => new Tube(LIMB_STEPS, sleeve, 7));
    this.legs = [0, 1].map(() => new Tube(LIMB_STEPS, denim, 7));
    this.hands = [1, -1].map(() => new THREE.Mesh(new THREE.IcosahedronGeometry(0.058, 1), skin));
    const leather = flat(0x6b4020, 0.8);
    const sole = flat(0x1c1512);
    for (const s of [1, -1]) {
      const boot = new THREE.Group();
      const foot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1).scale(0.72, 0.62, 1.25), leather);
      foot.position.set(0, 0.055, 0.04);
      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.062, 0.08, 8), leather);
      ankle.position.y = 0.09;
      const under = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.028, 0.245), sole);
      under.position.set(0, 0.014, 0.04);
      boot.add(foot, ankle, under);
      mergeFixed(boot);
      boot.position.x = s * 0.115;
      boot.rotation.y = s * 0.3;
      this.boots.push(boot);
      this.add(boot);
    }
    const can = createCans([new THREE.Matrix4().makeTranslation(0, -0.07, 0)], this.random, { isCloseUp: true, kinds: [look.seed % BEERS.length] });
    this.labels = can[1];
    this.can.add(...can);
    this.add(this.body, ...this.arms, ...this.legs, ...this.hands, this.can, this.staff);
    this.traverse((part) => {
      if ((part as THREE.Mesh).isMesh && !this.head.getObjectById(part.id)) part.castShadow = part.receiveShadow = true;
    });
  }

  /** How many empties are taped to the staff. */
  setStaff(cans: number) {
    if (cans < this.cans) {
      this.staff.reset();
      this.cans = 0;
    }
    for (; this.cans < cans; this.cans++) this.staff.extend(this.cans % 10);
  }

  /** The kind of beer in their hand, or a negative number for none. */
  setBeer(kind: number, isDrinking: boolean) {
    this.hasBeer = kind in BEERS;
    this.isDrinking = isDrinking && this.hasBeer;
    if (!this.hasBeer || kind === this.beer) return;
    this.beer = kind;
    this.labels.setColorAt(0, this.tint.setHex(BEERS[kind].color));
    this.labels.instanceColor!.needsUpdate = true;
  }

  /** Only the biggest parts keep theirs, as the fire draws every shadow six times. */
  useFewShadows() {
    this.traverse((part) => (part.castShadow = false));
    this.shirt.children[0].castShadow = true;
    for (const leg of this.legs) leg.castShadow = true;
    this.head.useOneShadow();
  }

  hic() {
    this.hiccup = 1;
    this.napping = 0;
    this.nod.speed -= 3.2;
    this.roll.speed += this.random(-1.5, 1.5);
    this.untilHiccup = this.random(5, 11);
  }

  update(delta: number) {
    delta = Math.min(delta, 0.05);
    this.time += delta;
    this.shown = damp(this.shown, clamp(this.drunkenness, 0, 1), 5, delta);
    const drunk = this.shown;
    const face = expressionAt(drunk);
    const { sway } = face;
    this.passTime(delta, face.sleepy);

    // Two slow waves that never quite line up, so it doesn't look like dancing.
    const t = this.time;
    const side = sway * (0.11 * Math.sin(t * 1.15) + 0.07 * Math.sin(t * 0.63 + 2) + 0.02 * Math.sin(t * 2.9));
    const front = sway * (0.08 * Math.sin(t * 0.87 + 1) + 0.05 * Math.sin(t * 1.43));
    const breath = Math.sin(t * lerp(1.6, 1, drunk));
    this.body.rotation.set(front + 0.05 * face.slump, sway * 0.12 * Math.sin(t * 0.5), side);
    this.body.position.y = -0.05 * face.slump + 0.03 * this.hiccup + 0.002 * breath;
    this.body.updateMatrix();
    this.shirt.scale.set(1 + 0.008 * breath, 1 - 0.24 * face.belly - 0.05 * this.hiccup, 1 + 0.012 * breath + 0.05 * face.belly);

    const nap = smoothstep(this.napping, 0.3, 0.92) * face.sleepy;
    this.moveHead(delta, sway, side, front, 0.12 * face.slump + 0.42 * nap);
    this.head.scale.set(1 + 0.03 * this.hiccup, 1 - 0.05 * this.hiccup, 1);

    this.head.getWorldPosition(this.from);
    this.to.copy(this.lookAtPoint);
    this.head.worldToLocal(this.to);
    this.to.y -= 0.42;
    const blink = this.blinking > 0 ? Math.sin(Math.min(1, this.blinking) * Math.PI) : 0;
    this.head.update(delta, face, {
      shut: Math.max(blink, nap),
      shock: this.hiccup ** 0.7,
      voice: this.voice * (1 - nap),
      yaw: Math.atan2(this.to.x, this.to.z),
      pitch: -Math.atan2(this.to.y, Math.hypot(this.to.x, this.to.z)),
    });
    this.walk(delta);
    this.moveLimbs(delta, face.cheers, face.tilt, face.slump, sway);
  }

  private passTime(delta: number, sleepy: number) {
    const drunk = this.shown;
    this.hiccup = damp(this.hiccup, 0, 7, delta);
    this.untilHiccup -= delta * smoothstep(drunk, 0.3, 0.7);
    if (this.untilHiccup < 0) this.hic();

    // Slower and slower.
    if (this.blinking > 0) this.blinking -= delta / lerp(0.16, 0.75, drunk);
    this.untilBlink -= delta;
    if (this.untilBlink < 0) {
      this.blinking = 1;
      this.untilBlink = this.random(1.8, 4.5);
    }

    if (sleepy < 0.4) this.napping = 0;
    else this.napping += delta / NAP;
    if (this.napping > 1) {
      // Wide awake! Wasn't sleeping!
      this.napping = -0.5;
      this.hiccup = 0.9;
      this.nod.speed -= 5;
    }
  }

  private moveHead(delta: number, sway: number, side: number, front: number, droop: number) {
    const stiff = lerp(90, 16, sway);
    const loss = lerp(16, 2.4, sway);
    const pull = (spring: { at: number; speed: number }, target: number) => {
      spring.speed += (stiff * (target - spring.at) - loss * spring.speed) * delta;
      spring.at = clamp(spring.at + spring.speed * delta, -0.6, 0.6);
    };
    // Late to follow the body, then too far.
    pull(this.roll, side * 1.3 + 0.1 * sway * Math.sin(this.time * 0.41));
    pull(this.nod, front * 0.8 + droop);
    this.head.rotation.set(this.nod.at, 0, this.roll.at);
  }

  /** One boot after the other, in whatever direction they're going. */
  private walk(delta: number) {
    const { x, y, z } = this.velocity;
    const speed = Math.hypot(x, z);
    this.pace = damp(this.pace, Math.min(speed, 6), 12, delta);
    this.stride += (this.pace * delta * Math.PI) / lerp(0.35, 0.8, this.pace / 6);
    if (speed > 0.1) this.heading.set(x / speed, 0, z / speed).applyQuaternion(this.turned.copy(this.quaternion).invert());
    const reach = Math.min(0.2, this.pace * 0.08);
    const lift = Math.min(0.13, this.pace * 0.04);
    const isFlying = Math.abs(y) > 0.3;
    this.boots.forEach((boot, i) => {
      const s = i === 0 ? 1 : -1;
      const phase = this.stride + i * Math.PI;
      const along = reach * Math.sin(phase);
      const up = isFlying ? 0.06 + 0.05 * i : lift * Math.max(0, Math.cos(phase));
      boot.position.set(s * 0.115 + this.heading.x * along, up, this.heading.z * along);
      boot.rotation.x = lift * 3 * -Math.sin(phase);
    });
    this.body.position.y += lift * 0.35 * Math.abs(Math.cos(this.stride));
    this.body.updateMatrix();
  }

  /** Both hands on the thing they carry. */
  private grip(thing: THREE.Object3D, delta: number) {
    const share = 1 - Math.exp(-20 * delta);
    this.hands.forEach((hand, i) => {
      const s = i === 0 ? 1 : -1;
      this.worldToLocal(this.to.copy(thing.position));
      this.to.x += s * 0.12;
      this.to.y -= 0.05;
      hand.position.lerp(this.to, share);
      this.from.set(s * 0.15, 0.735, 0).applyMatrix4(this.body.matrix);
      this.placeLimb(this.arms[i], this.from, hand.position, this.knee.set(s * 0.06, -0.06, 0), 0.05, 0.042);
    });
  }

  private moveLimbs(delta: number, cheers: number, tilt: number, slump: number, sway: number) {
    const [left, right] = this.hands;
    const { from, to, knee, time, carried } = this;
    this.can.visible = this.hasBeer && !carried;
    if (!this.hasBeer) cheers = tilt = 0;
    // The beer.
    to.set(lerp(0.3, 0.44, cheers), lerp(0.52, 0.98, cheers), 0.23 - 0.08 * cheers);
    if (!this.hasBeer) to.set(0.3, 0.42, 0.06);
    if (this.isDrinking) to.set(0.05, 1.0, 0.4);
    to.y += 0.03 * sway * Math.sin(time * 2.1);
    to.applyMatrix4(this.body.matrix);
    left.position.lerp(to, 1 - Math.exp(-9 * delta));
    this.can.position.copy(left.position).add(knee.set(0.012, 0.02, 0.055));
    if (this.isDrinking) this.can.rotation.set(-1.75, 0, 0);
    else this.can.rotation.set(0.15 + 0.3 * tilt, 0, -0.95 * tilt - 0.15 * sway * Math.sin(time * 1.6));
    this.placeLimb(this.arms[0], from.set(0.15, 0.735, 0).applyMatrix4(this.body.matrix), left.position, knee.set(0.13, -0.1, -0.03), 0.05, 0.042);

    // The staff stands on the ground, and does its best.
    this.staff.visible = this.cans > 0 && !carried;
    if (this.staff.visible) {
      const lean = 0.1 * sway * Math.sin(time * 1.15);
      to.set(-0.4 - lean * 0.6, 0.66 - 0.05 * slump, 0.2);
      right.position.lerp(to, 1 - Math.exp(-9 * delta));
      this.staff.update(delta, false);
      this.staff.position.copy(right.position);
      this.staff.position.z += 0.045;
      this.staff.rotation.set(0.06, 0, lean + 0.06);
    } else {
      to.set(-0.3, 0.42, 0.06).applyMatrix4(this.body.matrix);
      right.position.lerp(to, 1 - Math.exp(-9 * delta));
    }
    this.placeLimb(this.arms[1], from.set(-0.15, 0.735, 0).applyMatrix4(this.body.matrix), right.position, knee.set(-0.12, -0.08, -0.03), 0.05, 0.042);

    if (carried) this.grip(carried, delta);

    // The body leans, the boots don't, so the knees have to sort it out.
    this.legs.forEach((leg, i) => {
      const s = i === 0 ? 1 : -1;
      from.set(s * 0.09, HIP, 0).applyMatrix4(this.body.matrix);
      to.copy(this.boots[i].position);
      to.y += 0.13;
      this.placeLimb(leg, from, to, knee.set(s * 0.05 * slump, 0, 0.03 + 0.1 * slump), 0.085, 0.066);
    });
  }

  private placeLimb(limb: Tube, from: THREE.Vector3, to: THREE.Vector3, bend: THREE.Vector3, thick: number, thin: number) {
    this.points.forEach((point, i) => {
      const t = i / (LIMB_STEPS - 1);
      point.lerpVectors(from, to, t).addScaledVector(bend, 4 * t * (1 - t));
    });
    limb.bend(this.points, (t) => lerp(thick, thin, t), SIDEWAYS);
  }

  dispose() {
    this.traverse((part) => {
      const mesh = part as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
  }
}

/** A lumberjack's shirt. */
function createPlaid(hex: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const context = canvas.getContext('2d')!;
  context.fillStyle = `#${hex.toString(16).padStart(6, '0')}`;
  context.fillRect(0, 0, 64, 64);
  context.fillStyle = '#0a0806a0';
  context.fillRect(0, 0, 32, 64);
  context.fillRect(0, 0, 64, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 4);
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

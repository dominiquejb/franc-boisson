import { attribute, color, float, mix, positionLocal, uniform, vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { mergeFixed } from '../scene/merge';
import { seededRandom } from '../scene/random';
import type { Look } from './looks';
import type { Expression } from './stages';
import { Tube } from './tube';

/** Half the size of a head, in metres. The whole body is about 1.65 m, so it's a big one. */
const HALF = new THREE.Vector3(0.33, 0.42, 0.3);
const MOUTH_Y = -0.15;
const EYE = { x: 0.128, y: 0.065, radius: 0.108 };
const LIP_STEPS = 16;
const MOUTH_ROWS = 5;
const TEETH = 6;
const FORWARD = new THREE.Vector3(0, 0, 1);
const ACROSS = new THREE.Vector3(1, 0, 0);

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** What the head does from moment to moment, on top of its expression. */
export interface Moment {
  /** 1 with the eyes shut, for a blink or a nap. */
  shut: number;
  /** 1 right at a hiccup, or when startled. */
  shock: number;
  /** How loud they talk. */
  voice: number;
  /** Where they look, in radians. */
  yaw: number;
  pitch: number;
}

const flat = (hex: number, roughness = 0.85) => new THREE.MeshStandardMaterial({ color: hex, roughness, flatShading: true });

/** A potato with a face. Its origin is the neck. */
export class Head extends THREE.Group {
  private readonly jaw = uniform(0);
  private readonly flush = uniform(0);
  private readonly sick = uniform(0);
  private readonly skull = new THREE.Group();
  private readonly eyes: Eye[];
  private readonly brows: THREE.Mesh[];
  private readonly nose = new THREE.Group();
  private readonly hat = new THREE.Group();
  private readonly mouth: THREE.BufferAttribute;
  private readonly lips: Tube;
  private readonly tongue: Tube;
  private readonly drool: Tube;
  private readonly teeth: THREE.InstancedMesh;
  private readonly crooked: number[];
  private readonly outline = Array.from({ length: LIP_STEPS * 2 }, () => new THREE.Vector3());
  private readonly path = Array.from({ length: 8 }, () => new THREE.Vector3());
  private readonly tip = new THREE.Vector3();
  private readonly pose = new THREE.Object3D();
  private time = 0;

  constructor(private readonly look: Look) {
    super();
    const random = seededRandom(look.seed + 11);
    this.crooked = Array.from({ length: TEETH }, () => random(-0.16, 0.16));
    this.skull.position.y = HALF.y * 0.86;
    this.add(this.skull);

    const base = this.createShape();
    const skin = this.createSkin(attribute<'float'>('blush', 'float'), true);
    const lidSkin = this.createSkin(float(0.6));
    const head = new THREE.Mesh(base, skin);
    this.skull.add(head);
    this.addHair(base);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 1).scale(0.45, 1.1, 0.75), lidSkin);
      this.surface(s * 0.4, -0.02, ear.position, true);
      ear.position.x += s * 0.025;
      ear.rotation.set(0, s * -0.5, s * -0.15);
      this.skull.add(ear);
    }

    this.eyes = [1, -1].map((s) => {
      // One is always a bit bigger. Nobody around this fire is symmetrical.
      const eye = new Eye(EYE.radius * look.eyes * (s > 0 ? 1.06 : 0.94), lidSkin, look.iris);
      this.surface(s * EYE.x, EYE.y, eye.position);
      eye.position.z -= 0.045;
      eye.position.x += s * 0.004;
      this.skull.add(eye);
      return eye;
    });
    const browHair = flat(look.hair);
    this.brows = [1, -1].map(() => {
      const brow = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1).scale(0.09, 0.024, 0.026), browHair);
      this.skull.add(brow);
      return brow;
    });

    const noseSkin = this.createSkin(float(1));
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.066, 1).scale(1.05, 0.95, 1.1), noseSkin);
    this.nose.add(bulb);
    for (const s of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.IcosahedronGeometry(0.036, 1), noseSkin);
      nostril.position.set(s * 0.052, -0.016, -0.018);
      this.nose.add(nostril);
    }
    mergeFixed(this.nose);
    this.surface(0, -0.035, this.nose.position);
    this.nose.position.z += 0.02;
    this.skull.add(this.nose);

    const inside = new THREE.BufferGeometry();
    this.mouth = new THREE.BufferAttribute(new Float32Array((LIP_STEPS + 1) * MOUTH_ROWS * 3), 3);
    this.mouth.setUsage(THREE.DynamicDrawUsage);
    const index: number[] = [];
    for (let r = 0; r < MOUTH_ROWS - 1; r++) {
      for (let c = 0; c < LIP_STEPS; c++) {
        const a = r * (LIP_STEPS + 1) + c;
        const below = a + LIP_STEPS + 1;
        index.push(a, below, a + 1, a + 1, below, below + 1);
      }
    }
    inside.setIndex(index);
    inside.setAttribute('position', this.mouth);
    const hole = new THREE.Mesh(inside, flat(0x2a0609, 1));
    hole.frustumCulled = false;
    this.lips = new Tube(LIP_STEPS * 2, this.createSkin(float(0.8), false, 0.62), 5, true);
    this.tongue = new Tube(8, flat(0xd8506a, 0.35), 8);
    this.drool = new Tube(8, new THREE.MeshStandardMaterial({
      color: 0xd8eef5, roughness: 0.05, transparent: true, opacity: 0.65, flatShading: true,
    }), 5);
    this.teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), flat(0xf3ead0, 0.4), TEETH);
    this.teeth.frustumCulled = false;
    this.skull.add(hole, this.lips, this.tongue, this.drool, this.teeth);

    if (look.facial === 'moustache') this.addMoustache(browHair);
    this.addHat();
    for (const part of [head, bulb, ...this.brows]) part.castShadow = true;
    head.receiveShadow = true;
  }

  useOneShadow() {
    this.traverse((part) => (part.castShadow = false));
    this.skull.children[0].castShadow = true;
  }

  update(delta: number, face: Expression, { shut, shock, voice, yaw, pitch }: Moment) {
    this.time += delta;
    this.flush.value = face.flush;
    this.sick.value = face.sick;
    this.nose.scale.setScalar(this.look.nose * (1 + 0.28 * Math.min(1, face.flush)));

    const drift = 0.16 * face.bloodshot;
    this.eyes.forEach((eye, i) => {
      const s = i === 0 ? 1 : -1;
      const [lid, out, rise, brow] = i === 0
        ? [face.lidLeft, face.outLeft, face.upLeft, face.browLeft]
        : [face.lidRight, face.outRight, face.upRight, face.browRight];
      const open = Math.max(lid * (1 - shut), shock * 1.15);
      // Each eye drifts around at its own pace.
      const wander = drift * Math.sin(this.time * (0.7 + 0.23 * i) + i * 2);
      const attention = 1 - 0.75 * face.bloodshot;
      eye.update(open, face.smile * 0.35, s * face.browTilt * 0.35, face.pupil * (1 - 0.35 * shock), face.bloodshot, {
        yaw: yaw * attention + s * out + wander,
        pitch: pitch * attention - rise + wander * 0.6,
      });
      const mesh = this.brows[i];
      this.surface(s * EYE.x * 1.06, EYE.y + EYE.radius * 1.1 + 0.022 * (brow + shock), mesh.position);
      mesh.position.z += 0.045;
      mesh.rotation.set(-0.35, s * 0.35, s * (-0.1 - face.browTilt * 0.55 - brow * 0.08));
    });

    // The mouth isn't cut out of the head. It lies on top, and the jaw below stretches with it.
    const open = clamp(Math.max(face.mouthOpen * (1 - 0.45 * voice), 0) + voice * 0.65 + shock * 0.35, 0, 1.25);
    this.jaw.value = open * 0.1;
    this.shapeMouth(face, open, voice);

    this.hat.position.set(-0.02 * face.hat, 0.25 - 0.085 * face.hat, 0.03 * face.hat);
    this.hat.rotation.set(-0.1 + 0.2 * face.hat, this.look.hat === 'cap' ? -1.1 * face.hat : 0, 0.42 * face.hat);
  }

  private shapeMouth(face: Expression, open: number, voice: number) {
    const width = face.mouthWidth * (1 - 0.2 * voice);
    const shift = 0.02 * face.skew;
    const point = (s: number, row: number, out: THREE.Vector3) => {
      const round = Math.sqrt(Math.max(0, 1 - s * s));
      const middle = MOUTH_Y + face.smile * 0.055 * (s * s - 0.45) + face.skew * 0.032 * s;
      const top = middle + open * 0.018 * round;
      const bottom = middle - (0.004 + open * 0.135 * (1 - 0.35 * face.skew * s)) * round ** 0.8;
      this.surface(s * width - shift, lerp(top, bottom, row), out);
      out.z += 0.007;
      return top - bottom;
    };
    const p = this.tip;
    for (let r = 0; r < MOUTH_ROWS; r++) {
      for (let c = 0; c <= LIP_STEPS; c++) {
        point((c / LIP_STEPS) * 2 - 1, r / (MOUTH_ROWS - 1), p);
        this.mouth.setXYZ(r * (LIP_STEPS + 1) + c, p.x, p.y, p.z);
      }
    }
    this.mouth.needsUpdate = true;
    for (let i = 0; i < LIP_STEPS; i++) {
      point((i / LIP_STEPS) * 2 - 1, 0, this.outline[i]);
      point(1 - (i / LIP_STEPS) * 2, 1, this.outline[i + LIP_STEPS]);
    }
    const lipSize = 0.013 + 0.004 * face.bloodshot;
    this.lips.bend(this.outline, () => lipSize, FORWARD);

    for (let i = 0; i < TEETH; i++) {
      const gap = point(((i + 0.5) / TEETH) * 1.5 - 0.75, 0.02, this.pose.position);
      const height = i === this.look.missingTooth ? 0 : Math.min(0.036, gap * 0.6);
      this.pose.position.z += 0.004;
      this.pose.rotation.set(0, 0, this.crooked[i]);
      this.pose.scale.set((width * 1.5 / TEETH) * 0.94, Math.max(1e-4, height), height > 0.006 ? 0.014 : 1e-4);
      this.pose.updateMatrix();
      this.teeth.setMatrixAt(i, this.pose.matrix);
    }
    this.teeth.instanceMatrix.needsUpdate = true;

    // Rests in the mouth, then crawls over the lip and hangs there.
    const out = face.tongue * (1 - 0.6 * voice);
    const wag = Math.sin(this.time * 2.3) * 0.012 * out;
    const gap = point(-0.1, 0.72, p);
    this.path.forEach((at, i) => {
      const t = i / (this.path.length - 1);
      const over = Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5);
      at.set(p.x + wag * t * t, p.y - t * t * 0.17 * out - t * 0.03 * out + (1 - t) * 0.02 * open, p.z - 0.004 + over * (0.012 + 0.05 * out));
    });
    const plump = Math.min(1, gap * 14);
    this.tongue.visible = gap > 0.02;
    this.tongue.bend(this.path, (t) => 0.001 + 0.05 * plump * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 4)), ACROSS, 0.3);

    point(-0.8, 1, p);
    const string = face.drool * (0.09 + 0.05 * Math.sin(this.time * 1.1));
    this.path.forEach((at, i) => {
      const t = i / (this.path.length - 1);
      at.set(p.x + 0.008 * t * Math.sin(this.time * 1.7), p.y - t * string, p.z + 0.016 - 0.01 * t);
    });
    this.drool.visible = face.drool > 0.05;
    this.drool.bend(this.path, (t) => 0.004 + 0.008 * t ** 6, ACROSS);
  }

  /** Where the potato's skin is in this direction, before the jaw moves. */
  private potato(x: number, y: number, z: number, out: THREE.Vector3) {
    const { width, jowls, lumps } = this.look;
    const bump = 1 + 0.018 * lumps * (Math.sin(x * 4 + 1) + Math.sin(y * 5 + x * 3 + this.look.seed) + Math.sin(z * 4 + y * 2));
    const heavy = 1 + jowls * smoothstep(-y, -0.1, 0.75) - 0.08 * smoothstep(y, 0.1, 1);
    return out.set(x * HALF.x * width * heavy, y * HALF.y, z * HALF.z * (0.5 + 0.5 * heavy)).multiplyScalar(bump);
  }

  private jawAt(y: number, z: number) {
    return smoothstep(MOUTH_Y - y, 0, 0.09) * smoothstep(z, -0.12, 0.1);
  }

  /** The place on the front of the face with this x and y, with the jaw where it is now. */
  private surface(x: number, y: number, out: THREE.Vector3, isWidest = false) {
    let [u, v] = [x / HALF.x, y / HALF.y];
    let rest = y;
    for (let i = 0; i < 5; i++) {
      const length = Math.hypot(u, v);
      if (length > 1 || isWidest) [u, v] = [u / length, v / length];
      this.potato(u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v)), out);
      if (isWidest) return out;
      rest = y + this.jaw.value * this.jawAt(rest, out.z);
      u += (x - out.x) / HALF.x;
      v += (rest - out.y) / HALF.y;
    }
    out.x = x;
    out.y = y;
    return out;
  }

  private createShape() {
    const geometry = new THREE.IcosahedronGeometry(1, 8);
    const position = geometry.getAttribute('position');
    const jaw = new Float32Array(position.count);
    const blush = new Float32Array(position.count);
    const p = new THREE.Vector3();
    const near = (x: number, y: number, size: number) => Math.exp(-((Math.abs(p.x) - x) ** 2 + (p.y - y) ** 2) / size ** 2);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).normalize();
      this.potato(p.x, p.y, p.z, p);
      position.setXYZ(i, p.x, p.y, p.z);
      jaw[i] = this.jawAt(p.y, p.z);
      const front = smoothstep(p.z, 0, 0.15);
      blush[i] = Math.max(0.22, front * Math.max(near(0.2, -0.07, 0.1), near(0, -0.03, 0.13)));
    }
    geometry.setAttribute('jaw', new THREE.BufferAttribute(jaw, 1));
    geometry.setAttribute('blush', new THREE.BufferAttribute(blush, 1));
    geometry.computeVertexNormals();
    return geometry;
  }

  private createSkin(blush: THREE.Node<'float'>, hasJaw = false, shade = 1) {
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.75, flatShading: true });
    const skin = color(new THREE.Color(this.look.skin).multiplyScalar(shade));
    const pale = mix(skin, color(0x8fa843).mul(shade), this.sick.mul(float(1).sub(blush)).mul(0.5));
    material.colorNode = mix(pale, color(0xd42a18).mul(shade), this.flush.mul(blush).mul(0.85).clamp(0, 1));
    if (hasJaw) material.positionNode = this.withJaw();
    return material;
  }

  private withJaw() {
    return positionLocal.add(vec3(0, -1, 0).mul(attribute<'float'>('jaw', 'float')).mul(this.jaw));
  }

  /** Grows from the parts of the potato where `isHairy` says so. */
  private addHair(base: THREE.BufferGeometry) {
    const { hairStyle, facial, hat } = this.look;
    const position = base.getAttribute('position');
    const jaws = base.getAttribute('jaw');
    const places: number[] = [];
    const jaw: number[] = [];
    const middle = new THREE.Vector3();
    const p = new THREE.Vector3();
    const top = hat === 'none' ? 0.24 : 0.34;
    for (let i = 0; i < position.count; i += 3) {
      middle.set(0, 0, 0);
      for (let j = 0; j < 3; j++) middle.add(p.fromBufferAttribute(position, i + j));
      middle.divideScalar(3);
      const { x, y, z } = middle;
      let grow = 0;
      if (hairStyle !== 'bald' && y > -0.12 && (z < -0.03 || y > top + 0.25 * z * z)) grow = 0.03;
      if (hairStyle === 'mullet' && z < -0.06 && y <= 0) grow = 0.05;
      const isBeard = y < -0.12 && z > -0.02 && !(y > -0.215 && Math.abs(x) < 0.2);
      if (facial === 'beard' && isBeard) grow = 0.028;
      if (!grow) continue;
      for (let j = 0; j < 3; j++) {
        p.fromBufferAttribute(position, i + j);
        // Uneven, as nobody owns scissors.
        const tuft = grow * (1 + 0.5 * Math.sin(p.x * 60) * Math.sin(p.y * 50 + p.z * 40));
        const length = p.length();
        p.multiplyScalar((length + tuft) / length);
        // Business in front, party in the back.
        if (hairStyle === 'mullet' && z < -0.06 && p.y < -0.1) p.y -= (-0.1 - p.y) * 0.35;
        places.push(p.x, p.y, p.z);
        jaw.push(jaws.getX(i + j));
      }
    }
    if (!places.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
    geometry.setAttribute('jaw', new THREE.Float32BufferAttribute(jaw, 1));
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardNodeMaterial({ color: this.look.hair, roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
    material.positionNode = this.withJaw();
    this.skull.add(new THREE.Mesh(geometry, material));
  }

  private addMoustache(material: THREE.Material) {
    for (const s of [-1, 1]) {
      const half = new Tube(6, material, 6);
      const points = Array.from({ length: 6 }, (_, i) => {
        const t = i / 5;
        const at = this.surface(s * (0.005 + 0.15 * t), MOUTH_Y + 0.045 - 0.045 * t * t + 0.05 * t ** 5, new THREE.Vector3());
        at.z += 0.02 + 0.01 * t;
        return at;
      });
      half.bend(points, (t) => 0.004 + 0.026 * (1 - t) ** 0.6, FORWARD, 1.1);
      this.skull.add(half);
    }
  }

  private addHat() {
    const { hat, hatColor, width } = this.look;
    this.skull.add(this.hat);
    if (hat === 'none') return;
    const wool = flat(hatColor, 1);
    const trim = flat(hat === 'tuque' ? 0xf0ede2 : 0x26282c, 1);
    const [w, d] = [HALF.x * width * 0.92, HALF.z * 1.01];
    if (hat === 'tuque') {
      const dome = [[1, 0], [0.99, 0.09], [0.9, 0.17], [0.7, 0.26], [0.4, 0.33], [0.1, 0.355], [0, 0.355]];
      const cone = new THREE.LatheGeometry(dome.map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(w, 1, d);
      const brim = [[0.97, -0.035], [1.09, -0.03], [1.13, 0.02], [1.08, 0.065], [0.97, 0.07]];
      const rim = new THREE.LatheGeometry(brim.map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(w, 1, d);
      const pompom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 1), trim);
      pompom.position.y = 0.4;
      this.hat.add(new THREE.Mesh(cone, wool), new THREE.Mesh(rim, trim), pompom);
    } else {
      const dome = [[1.03, -0.01], [1.03, 0.06], [0.93, 0.17], [0.68, 0.24], [0.3, 0.27], [0, 0.275]];
      const crown = new THREE.LatheGeometry(dome.map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(w, 1, d);
      const peak = new THREE.CylinderGeometry(1, 1, 0.018, 12, 1, false, -Math.PI / 2, Math.PI).scale(w * 0.86, 1, 0.24);
      const visor = new THREE.Mesh(peak, trim);
      visor.position.set(0, 0.005, d * 0.86);
      visor.rotation.x = 0.16;
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.02), flat(0xf0ede2, 1));
      badge.position.set(0, 0.11, d * 0.98);
      badge.rotation.x = -0.3;
      this.hat.add(new THREE.Mesh(crown, wool), visor, badge);
    }
    mergeFixed(this.hat);
    for (const part of this.hat.children) part.castShadow = true;
  }
}

/** A ping-pong ball with two lids. */
class Eye extends THREE.Group {
  private readonly ball = new THREE.Group();
  private readonly pupil: THREE.Mesh;
  private readonly upper: THREE.Mesh;
  private readonly lower: THREE.Mesh;
  private readonly veins: THREE.MeshStandardMaterial;

  constructor(private readonly radius: number, skin: THREE.MeshStandardNodeMaterial, iris: number) {
    super();
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.25 });
    const cap = (size: number, angle: number, hex: number) =>
      new THREE.Mesh(
        new THREE.SphereGeometry(radius * size, 14, 4, 0, Math.PI * 2, 0, angle).rotateX(Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.15 }),
      );
    this.pupil = cap(1.022, 0.2, 0x08080a);
    this.veins = new THREE.MeshStandardMaterial({ map: createVeins(), transparent: true, opacity: 0, roughness: 0.3 });
    this.ball.add(
      new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), white),
      new THREE.Mesh(new THREE.SphereGeometry(radius * 1.005, 18, 14).rotateX(Math.PI / 2), this.veins),
      cap(1.012, 0.42, iris),
      this.pupil,
    );
    // The glint stays where the light is, whatever the eye does.
    const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.13, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(-0.3, 0.36, 0.89).multiplyScalar(radius);
    const lid = skin.clone();
    lid.side = THREE.DoubleSide;
    this.upper = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.09, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), lid);
    this.lower = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.07, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lid);
    this.add(this.ball, glint, this.upper, this.lower);
  }

  update(open: number, cheek: number, tilt: number, pupil: number, bloodshot: number, { yaw, pitch }: { yaw: number; pitch: number }) {
    // Smiling pushes the lower lid up.
    const lower = lerp(0.62, 0.3, clamp(cheek, 0, 1));
    this.lower.rotation.set(lower, 0, tilt * 0.4);
    this.upper.rotation.set(lerp(lower + 0.05, -0.95, clamp(open, 0, 1.2)), 0, tilt);
    this.ball.rotation.set(clamp(pitch, -0.7, 0.7), clamp(yaw, -0.75, 0.75), 0);
    // Wider, but still following the curve of the eye, or it would poke through the lid.
    this.pupil.scale.set(pupil, pupil, pupil ** 2);
    this.pupil.position.z = this.radius * 1.022 * (1 - pupil ** 2);
    this.veins.opacity = bloodshot;
  }
}

let veins: THREE.CanvasTexture | undefined;

/** Red squiggles, growing from the edge of the eye towards the middle. */
function createVeins() {
  if (veins) return veins;
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 256 });
  const context = canvas.getContext('2d')!;
  const random = seededRandom(5);
  // The middle of the eye is at the top of the picture.
  const pink = context.createLinearGradient(0, 40, 0, 150);
  pink.addColorStop(0, '#e0606000');
  pink.addColorStop(1, '#e0504890');
  context.fillStyle = pink;
  context.fillRect(0, 0, 512, 256);
  context.strokeStyle = '#c01818';
  for (let i = 0; i < 26; i++) {
    let [x, y] = [random(0, 512), 150];
    const end = random(50, 95);
    context.lineWidth = random(1.5, 3.5);
    context.beginPath();
    context.moveTo(x, y);
    while (y > end) context.lineTo((x += random(-9, 9)), (y -= random(5, 11)));
    context.stroke();
  }
  veins = new THREE.CanvasTexture(canvas);
  veins.colorSpace = THREE.SRGBColorSpace;
  return veins;
}

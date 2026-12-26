import { attribute, mix, step, vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BEERS } from '../beers';
import { CAN_HEIGHT, CAN_RADIUS, createReflections } from '../scene/cans';
import { BELOW, MAX_BELOW, MAX_CANS, placeCans, TAPE_HEIGHT } from '../scene/staff';

const SIDES = 9;
const TAPE = 0x8b9096;
/** What each point of a can is made of. */
const METAL = 0;
const LABEL = 1;
const TAPED = 2;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** The beer in someone's hand and all the empties on their staff, in one go. Simpler than up close. */
export class HandCans extends THREE.InstancedMesh {
  readonly beer = new THREE.Object3D();
  readonly staff = new THREE.Object3D();
  private readonly tints: THREE.InstancedBufferAttribute;
  private readonly color = new THREE.Color();
  private readonly place = new THREE.Matrix4();
  private taped = 0;
  private lift = 0;

  constructor() {
    geometry ??= createGeometry();
    // What's different about each can belongs to this one.
    const own = geometry.clone();
    super(own, (material ??= createMaterial()), MAX_CANS + 1);
    this.tints = new THREE.InstancedBufferAttribute(new Float32Array((MAX_CANS + 1) * 4), 4);
    own.setAttribute('tint', this.tints);
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.boundingSphere = new THREE.Sphere();
    this.setStaff(0);
    this.setBeer(0);
  }

  setBeer(kind: number) {
    this.paint(0, kind, false);
  }

  setStaff(cans: number) {
    cans = Math.min(cans, MAX_CANS);
    if (cans < this.taped) this.lift = 0;
    for (let i = 0; i < cans; i++) this.paint(i + 1, i % BEERS.length, true);
    this.taped = cans;
    this.boundingSphere!.set(new THREE.Vector3(0, 0.9, 0), 1.2 + cans * CAN_HEIGHT);
  }

  update(delta: number) {
    this.count = this.staff.visible ? this.taped + 1 : 1;
    this.visible = this.beer.visible || this.count > 1;
    if (!this.visible) return;
    this.lift = THREE.MathUtils.damp(this.lift, -Math.min(this.taped * CAN_HEIGHT * BELOW, MAX_BELOW), 6, delta);
    this.beer.updateMatrix();
    this.setMatrixAt(0, this.beer.visible ? this.beer.matrix : HIDDEN);
    this.staff.updateMatrix();
    for (let i = 1; i < this.count; i++) {
      this.place.makeTranslation(0, this.lift, 0).premultiply(this.staff.matrix).multiply(places()[i - 1]);
      this.setMatrixAt(i, this.place);
    }
    this.instanceMatrix.needsUpdate = true;
  }

  private paint(i: number, kind: number, isTaped: boolean) {
    const { r, g, b } = this.color.setHex(BEERS[kind].color);
    this.tints.setXYZW(i, r, g, b, Number(isTaped));
    this.tints.needsUpdate = true;
  }

  override dispose() {
    this.geometry.dispose();
    return super.dispose();
  }
}

let placed: THREE.Matrix4[] | undefined;
/** Everybody's staff is crooked in the same way. Nobody will notice. */
const places = () => (placed ??= placeCans().places);

let geometry: THREE.BufferGeometry | undefined;
let material: THREE.MeshStandardNodeMaterial | undefined;

function createGeometry() {
  const lathe = (profile: number[][]) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), SIDES);
  const made: [THREE.BufferGeometry, number][] = [
    [lathe([[0, 0.002], [0.026, 0], [CAN_RADIUS, 0.012], [CAN_RADIUS, 0.136], [0.0265, 0.153], [0, 0.153]]), METAL],
    [new THREE.CylinderGeometry(0.0338, 0.0338, 0.104, SIDES, 1, true).translate(0, 0.072, 0), LABEL],
    [new THREE.CylinderGeometry(CAN_RADIUS + 0.002, CAN_RADIUS + 0.002, TAPE_HEIGHT, SIDES, 1, true), TAPED],
  ];
  return mergeGeometries(made.map(([part, stuff]) => {
    const piece = part.toNonIndexed();
    piece.computeVertexNormals();
    piece.deleteAttribute('uv');
    piece.setAttribute('stuff', new THREE.BufferAttribute(new Float32Array(piece.getAttribute('position').count).fill(stuff), 1));
    return piece;
  }));
}

function createMaterial() {
  const made = new THREE.MeshStandardNodeMaterial({ envMap: createReflections(), envMapIntensity: 0.7 });
  const tint = attribute<'vec4'>('tint', 'vec4');
  const stuff = attribute<'float'>('stuff', 'float');
  const isLabel = step(0.5, stuff).mul(step(stuff, 1.5));
  const isTape = step(1.5, stuff);
  // There's no tape on a beer that isn't finished.
  made.maskNode = isTape.lessThan(0.5).or(tint.w.greaterThan(0.5));
  const metal = new THREE.Color(0xd9dce0);
  const tape = new THREE.Color(TAPE);
  made.colorNode = mix(mix(vec3(metal.r, metal.g, metal.b), tint.rgb, isLabel), vec3(tape.r, tape.g, tape.b), isTape);
  made.metalnessNode = mix(mix(1, 0.65, isLabel), 0.35, isTape);
  made.roughnessNode = mix(mix(0.24, 0.3, isLabel), 0.5, isTape);
  return made;
}

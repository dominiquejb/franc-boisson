import { attribute, color, Fn, float, fract, fwidth, mat3, mix, normalFlat, normalGeometry, normalLocal, normalViewGeometry, positionGeometry, reference, referenceBuffer, smoothstep, step, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createVeins } from './veins';

/*
 * A character has some forty parts, and up to six of them stand around the fire, which draws
 * everything again for its shadows. So all parts become one mesh, drawn in one go, with one
 * material for everybody. What differs from part to part is written into the vertices, and
 * the graphics card moves each one along with the part it came from.
 */

/** Room for every part that moves by itself. */
const MAX_JOINTS = 32;

/** What a part looks like. */
export interface Finish {
  color: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  /** Rounded instead of faceted. */
  isSmooth?: boolean;
  /** Doesn't need light. */
  isBright?: boolean;
  /** For skin: how much it goes red with drink, from 0 to 1. A `blush` attribute goes first. */
  blush?: number;
  /** For skin: how dark it is compared to the rest. */
  shade?: number;
  pattern?: 'plaid' | 'veins';
  /** Big enough to notice in a shadow. The fire draws those up to six times. */
  hasShadow?: boolean;
}

/** A shape on its way to becoming part of a character. */
export class Part extends THREE.Object3D {
  /** Whether its points move by themselves, and not only as a whole. */
  readonly isBendy: boolean = false;

  constructor(
    readonly geometry: THREE.BufferGeometry,
    readonly finish: Finish,
  ) {
    super();
  }
}

/** A part whose points are written again and again. */
export class BendyPart extends Part {
  override readonly isBendy = true;
  private points: Float32Array;
  private start = 0;

  constructor(count: number, index: number[], finish: Finish) {
    const geometry = new THREE.BufferGeometry();
    const points = new Float32Array(count * 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    geometry.setIndex(index);
    super(geometry, finish);
    this.points = points;
  }

  setPoint(i: number, x: number, y: number, z: number) {
    const at = this.start + i * 3;
    this.points[at] = x;
    this.points[at + 1] = y;
    this.points[at + 2] = z;
  }

  /** From now on its points are somewhere in a bigger list. */
  moveInto(points: Float32Array, start: number) {
    this.points = points;
    this.start = start;
  }
}

/** All parts of a character in one. Put `rig` in any pose, then call `follow`. */
export class Fused extends THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  // The material reads these for each character.
  jaw = 0;
  flush = 0;
  sick = 0;
  bloodshot = 0;
  readonly joints = new Float32Array(MAX_JOINTS * 16);
  private readonly bendyLength: number;

  /**
   * `rig` isn't in the scene. Only it and the `moving` things in it can still move afterwards:
   * everything else sticks to the nearest of those.
   */
  constructor(
    private readonly rig: THREE.Object3D,
    private readonly moving: readonly THREE.Object3D[],
  ) {
    super(undefined, (material ??= createMaterial()));
    if (moving.length > MAX_JOINTS) throw new Error(`${moving.length} moving parts, and there's room for ${MAX_JOINTS}`);
    rig.updateMatrixWorld(true);
    const parts: Part[] = [];
    rig.traverse((thing) => thing instanceof Part && parts.push(thing));
    // Together at the start, so that only that stretch has to be sent again.
    parts.sort((a, b) => Number(b.isBendy) - Number(a.isBendy));
    const pieces = parts.map((part) => createPiece(part, moving));
    this.geometry = mergeGeometries(pieces);
    const position = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    position.setUsage(THREE.DynamicDrawUsage);
    let start = 0;
    for (const part of parts) {
      if (!(part instanceof BendyPart)) break;
      part.moveInto(position.array as Float32Array, start);
      start += part.geometry.getAttribute('position').array.length;
    }
    this.bendyLength = start;
    const shadowLength = this.putShadowsFirst(parts, pieces);
    this.onBeforeShadow = () => this.geometry.setDrawRange(0, shadowLength);
    this.onAfterShadow = () => this.geometry.setDrawRange(0, Infinity);
    for (const part of parts) {
      part.geometry.dispose();
      if (!moving.includes(part)) part.removeFromParent();
    }
    for (const piece of pieces) piece.dispose();
    // Roomy enough for the longest arms. Without it, it would be drawn even behind the camera.
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.88, 0), 1.1);
    this.castShadow = this.receiveShadow = true;
  }

  /** Changes the order of the triangles, and returns how much of the index has a shadow. */
  private putShadowsFirst(parts: Part[], pieces: THREE.BufferGeometry[]) {
    const index = [...this.geometry.index!.array];
    const [withShadow, without]: number[][] = [[], []];
    let at = 0;
    parts.forEach(({ finish }, i) => {
      const end = at + pieces[i].index!.count;
      (finish.hasShadow ? withShadow : without).push(...index.slice(at, end));
      at = end;
    });
    this.geometry.setIndex([...withShadow, ...without]);
    return withShadow.length;
  }

  /** Takes over the pose of the rig. */
  follow() {
    this.rig.updateMatrixWorld();
    this.moving.forEach((thing, i) => {
      if (thing.visible) thing.matrixWorld.toArray(this.joints, i * 16);
      else this.joints.fill(0, i * 16, i * 16 + 16);
    });
    const position = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    position.clearUpdateRanges();
    position.addUpdateRange(0, this.bendyLength);
    position.needsUpdate = true;
  }
}

/** The shape of a part, with everything the material wants to know about it. */
function createPiece(part: Part, moving: readonly THREE.Object3D[]) {
  const { finish, isBendy } = part;
  let owner: THREE.Object3D = part;
  while (!moving.includes(owner)) owner = owner.parent!;
  // Its points are written later, so there'd be nothing to stick.
  if (isBendy && owner !== part && owner !== part.parent) throw new Error('A bendy part has to be in something that moves');
  const toOwner = owner.matrixWorld.clone().invert().multiply(part.matrixWorld);

  let piece = part.geometry.clone();
  const kept = new Set(['position', 'jaw', 'blush']);
  if (finish.isSmooth) kept.add('normal');
  if (finish.pattern) kept.add('uv');
  for (const name of Object.keys(piece.attributes)) if (!kept.has(name)) piece.deleteAttribute(name);
  // Bendy ones have to keep their points in order.
  if (!isBendy) piece = mergeVertices(piece, 1e-5);
  if (!isBendy) piece.applyMatrix4(toOwner);

  const { count } = piece.getAttribute('position');
  const fill = (size: number, values: (i: number) => number[]) =>
    new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => values(i)).flat()), size);
  if (!piece.hasAttribute('normal')) piece.setAttribute('normal', fill(3, () => [0, 1, 0]));
  if (!piece.hasAttribute('uv')) piece.setAttribute('uv', fill(2, () => [0, 0]));
  const { r, g, b } = new THREE.Color(finish.color);
  piece.setAttribute('color', fill(4, () => [r, g, b, Number(finish.isBright ?? false)]));
  const pattern = finish.pattern === 'plaid' ? 1 : finish.pattern === 'veins' ? 2 : 0;
  piece.setAttribute('finish', fill(4, () => [finish.roughness ?? 0.85, finish.metalness ?? 0, Number(finish.isSmooth ?? false), pattern]));
  const joint = moving.indexOf(owner);
  const blush = piece.getAttribute('blush');
  const jaw = piece.getAttribute('jaw');
  // Below zero for what isn't skin.
  piece.setAttribute('body', fill(4, (i) => [joint, blush?.getX(i) ?? finish.blush ?? -1, jaw?.getX(i) ?? 0, finish.shade ?? 1]));
  piece.deleteAttribute('blush');
  piece.deleteAttribute('jaw');
  return piece;
}

let material: THREE.MeshStandardNodeMaterial | undefined;

function createMaterial() {
  const made = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  const body = attribute<'vec4'>('body', 'vec4');
  const finish = attribute<'vec4'>('finish', 'vec4');
  const paint = attribute<'vec4'>('color', 'vec4');
  const joints = referenceBuffer('joints', 'mat4', MAX_JOINTS, null!) as unknown as { element(i: THREE.Node): THREE.Node<'mat4'> };
  const mine = (name: string) => reference(name, 'float', null!) as unknown as THREE.Node<'float'>;

  made.positionNode = Fn(() => {
    const joint = joints.element(body.x.toInt()).toVar();
    normalLocal.assign(mat3(joint).mul(normalGeometry));
    const dropped = positionGeometry.sub(vec3(0, body.z.mul(mine('jaw')), 0));
    return joint.mul(vec4(dropped, 1)).xyz;
  })();
  made.normalNode = mix(normalFlat, normalViewGeometry, step(0.5, finish.z)).normalize();

  made.colorNode = Fn(() => {
    const result = paint.rgb.toVar();
    // Skin turns green, and red where the blood goes.
    const blush = body.y.max(0);
    const shade = body.w;
    const isSkin = step(-0.5, body.y);
    const pale = mix(result, color(0x8fa843).mul(shade), mine('sick').mul(blush.oneMinus()).mul(0.5).mul(isSkin));
    result.assign(mix(pale, color(0xd42a18).mul(shade), mine('flush').mul(blush).mul(0.85).clamp(0, 1)));
    // A lumberjack's shirt: dark stripes both ways, darkest where they cross.
    const at = varying(uv()).mul(vec2(10, 4));
    const soft = fwidth(at).clamp(1e-4, 0.5);
    // How far it is to the nearest edge of a stripe.
    const wave = fract(at).sub(0.5).abs().sub(0.25).abs().oneMinus().sub(0.75);
    const inside = step(fract(at), vec2(0.5));
    const edge = smoothstep(vec2(0), soft, wave).mul(0.5).add(0.5);
    const stripes = mix(edge.oneMinus(), edge, inside);
    const plaid = float(1).sub(stripes.x.mul(0.885)).mul(float(1).sub(stripes.y.mul(0.885))).add(0.002);
    result.mulAssign(mix(float(1), plaid, step(0.5, finish.w).mul(step(finish.w, 1.5))));
    const veins = texture(createVeins(), uv());
    result.assign(mix(result, veins.rgb, veins.a.mul(mine('bloodshot')).mul(step(1.5, finish.w))));
    return result;
  })();
  made.emissiveNode = paint.rgb.mul(paint.w);
  made.roughnessNode = finish.x;
  made.metalnessNode = finish.y;
  return made;
}

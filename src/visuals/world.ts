import {
  cameraPosition, color, float, floor, hash, instanceIndex, mix, mx_cell_noise_float, mx_fractal_noise_float, mx_noise_float, mx_worley_noise_vec2,
  normalize, positionGeometry, positionLocal, positionWorld, select, sin, smoothstep, uniform, uv, varying, vec2, vec3,
} from 'three/tsl';
import * as THREE from 'three/webgpu';
import type { Logs } from '../scene/logs';
import type { Amounts, Effect } from './effects';

type Swap = { effect: Effect; mesh: THREE.Mesh; plain: THREE.Material; make: () => THREE.Material };

const CORE_HEIGHT = 0.42;
const PUFFS = 40;
const CURTAIN_LAYERS = 14;
const WINDOWS = [-1.5, 1.5].map((x) => new THREE.Vector3(x, 1.35, 2));

/**
 * The effects that are part of the scene. Anything switched off gives back the game's
 * own materials, so that it costs nothing.
 */
export class WorldEffects {
  private readonly time = uniform(0);
  private readonly fireSize = uniform(1);
  private readonly extras = new Map<Effect, THREE.Object3D>();
  private readonly swaps: Swap[] = [];
  private readonly made = new Map<string, THREE.Material>();
  private readonly fireHalo: THREE.Sprite;
  private readonly plainLogs: THREE.MeshStandardNodeMaterial;
  private readonly casters: THREE.Mesh[] = [];
  private readonly dome: THREE.Mesh;
  private readonly plainDome: THREE.MeshBasicNodeMaterial;

  constructor(
    scene: THREE.Scene,
    private readonly moonlight: THREE.DirectionalLight,
    surroundings: THREE.Object3D,
    sky: THREE.Object3D,
    private readonly logs: Logs,
    /** Sits in the middle of the tower, only for its shadows. */
    private readonly core: THREE.PointLight,
    private readonly amounts: Amounts,
  ) {
    this.plainLogs = logs.mesh.material as THREE.MeshStandardNodeMaterial;
    this.dome = sky.children[0] as THREE.Mesh;
    this.plainDome = this.dome.material as THREE.MeshBasicNodeMaterial;
    const [ground, trees, yard, leaves] = surroundings.children as THREE.Mesh[];
    this.casters.push(trees, leaves);
    yard.traverse((part) => {
      if (part instanceof THREE.Mesh) this.casters.push(part);
    });
    const swap = (effect: Effect, mesh: THREE.Mesh, make: () => THREE.Material) =>
      this.swaps.push({ effect, mesh, plain: mesh.material as THREE.Material, make });
    for (const swaying of [trees, leaves]) swap('wind', swaying, () => this.swaying(swaying));
    swap('wet', ground, () => this.wet(ground));

    const smoke = this.createSmoke();
    const haze = new THREE.Group();
    this.fireHalo = halo(new THREE.Color(1, 0.36, 0.09), 0.16, 5.5, this.amounts.haze);
    this.fireHalo.position.y = 0.6;
    // It would end in a hard line where it meets the ground.
    this.fireHalo.material.depthTest = false;
    haze.add(this.fireHalo);
    yard.updateWorldMatrix(true, true);
    for (const at of WINDOWS) {
      const glow = halo(new THREE.Color(1, 0.5, 0.18), 0.3, 2.4, this.amounts.haze);
      glow.position.copy(yard.localToWorld(at.clone()));
      haze.add(glow);
    }
    const lamp = halo(new THREE.Color(1, 0.62, 0.26), 0.5, 3.2, this.amounts.haze);
    lamp.position.copy(yard.localToWorld(new THREE.Vector3(3.0, 2.2, 2.6)));
    haze.add(lamp);
    this.extras.set('smoke', smoke).set('haze', haze);
    scene.add(smoke, haze);

    // Further off than in the game, but in the same direction, to reach over the trees.
    const shadow = moonlight.shadow;
    shadow.mapSize.set(2048, 2048);
    Object.assign(shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 100 });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = -0.002;
    shadow.normalBias = 0.06;
    // Nothing big moves, so it's drawn once.
    shadow.autoUpdate = false;
  }

  apply(on: ReadonlySet<Effect>) {
    this.core.visible = on.has('beams');
    for (const [name, extra] of this.extras) extra.visible = on.has(name);
    for (const { effect, mesh, plain, make } of this.swaps) {
      mesh.material = on.has(effect) ? this.once(effect + mesh.id, make) : plain;
    }
    const wood = (['embers', 'pixels', 'beams'] as const).filter((name) => on.has(name));
    this.logs.mesh.material = wood.length ? this.once(wood.join(), () => this.fancyLogs(wood)) : this.plainLogs;
    const lights = (['milkyWay', 'aurora'] as const).filter((name) => on.has(name));
    this.dome.material = lights.length ? this.once(lights.join(), () => this.fancySky(lights)) : this.plainDome;

    const hasMoon = on.has('moon');
    this.moonlight.castShadow = hasMoon;
    this.moonlight.shadow.needsUpdate = hasMoon;
    for (const mesh of this.casters) mesh.castShadow = hasMoon;
    this.moonlight.intensity = hasMoon ? 0.22 + 1.5 * this.amounts.moon.value : 0.22;
  }

  update(delta: number, fireLevel: number) {
    this.time.value += delta;
    this.fireSize.value = fireLevel;
    const flicker = 1 + 0.05 * Math.sin(this.time.value * 9.1) + 0.04 * Math.sin(this.time.value * 15.7);
    this.fireHalo.scale.setScalar(5.5 * Math.sqrt(fireLevel) * flicker);
  }

  private once(key: string, make: () => THREE.Material) {
    let material = this.made.get(key);
    if (!material) this.made.set(key, (material = make()));
    return material;
  }

  private swaying(trees: THREE.Mesh) {
    const { color, vertexColors, flatShading } = trees.material as THREE.MeshLambertMaterial;
    const material = new THREE.MeshLambertNodeMaterial({ color, vertexColors, flatShading });
    // Already where each tree stands. The tops move, the trunks don't.
    const at = positionLocal;
    const phase = at.x.mul(0.35).add(at.z.mul(0.27));
    const gust = mx_noise_float(vec3(at.xz.mul(0.06), this.time.mul(0.35))).mul(0.5).add(0.7);
    const lean = sin(this.time.mul(1.3).add(phase)).mul(0.6).add(sin(this.time.mul(2.9).add(phase.mul(2.3))).mul(0.25)).add(0.5);
    const reach = at.y.div(7).max(0).pow(2).mul(0.42).mul(gust).mul(lean).mul(this.amounts.wind);
    material.positionNode = at.add(vec3(reach, 0, reach.mul(0.4)));
    return material;
  }

  private wet(ground: THREE.Mesh) {
    const plain = ground.material as THREE.MeshStandardNodeMaterial;
    const material = new THREE.MeshStandardNodeMaterial();
    const puddles = smoothstep(0.0, 0.22, mx_fractal_noise_float(vec3(positionWorld.xz.mul(0.55), 3), 3)).mul(this.amounts.wet).clamp();
    material.colorNode = vec3(plain.colorNode as THREE.Node<'vec3'>).mul(mix(float(0.85), float(0.35), puddles));
    material.roughnessNode = mix(float(0.8), float(0.22), puddles);
    return material;
  }

  private fancyLogs(effects: readonly Effect[]) {
    const { plainLogs: plain, time, amounts } = this;
    const material = plain.clone() as THREE.MeshStandardNodeMaterial;
    material.positionNode = plain.positionNode;
    material.castShadowPositionNode = plain.castShadowPositionNode;
    const at = positionGeometry;
    if (effects.includes('beams')) {
      // Burning logs cast no shadow, or they'd smother the fire. They are what cuts its light
      // into beams though, so they do for the light in the tower, which sits lower.
      material.castShadowPositionNode = select(
        cameraPosition.y.lessThan(CORE_HEIGHT + 0.05),
        plain.positionNode as THREE.Node<'vec3'>,
        plain.castShadowPositionNode as THREE.Node<'vec3'>,
      );
    }
    if (effects.includes('pixels')) {
      const cell = mx_cell_noise_float(floor(at.mul(55)));
      const streak = mx_cell_noise_float(floor(at.mul(vec3(55, 55, 9))).add(31));
      const shade = cell.mul(0.45).add(streak.mul(0.6)).add(0.45);
      material.colorNode = vec3(plain.colorNode as THREE.Node<'vec3'>).mul(mix(float(1), shade, amounts.pixels));
    }
    if (effects.includes('embers')) {
      // The bark splits into small plates, with the heat showing between them.
      const cell = mx_worley_noise_vec2(at.mul(vec3(17, 17, 11)).add(mx_noise_float(at.mul(14)).mul(0.35)));
      const gap = cell.y.sub(cell.x);
      const breath = mx_noise_float(vec3(at.xy.mul(5), at.z.mul(5).add(time.mul(0.5)))).mul(0.9).add(0.6).max(0.1);
      const crack = smoothstep(0.015, 0.11, gap).oneMinus().mul(breath).mul(7).mul(amounts.embers).add(0.2);
      // Cold logs only glow when they're pointed at, which should stay as it is.
      const heat = smoothstep(0.4, 0.8, this.logs.look.w).oneMinus();
      material.emissiveNode = this.logs.look.xyz.mul(mix(float(1), crack, heat));
    }
    return material;
  }

  private fancySky(effects: readonly Effect[]) {
    const { plainDome: plain, time, amounts } = this;
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
    const up = normalize(positionLocal);
    let sky: THREE.Node<'vec3'> = vec3(plain.colorNode as THREE.Node<'vec3'>);
    if (effects.includes('milkyWay')) {
      const across = up.dot(normalize(vec3(0.75, 0.42, 0.3)));
      const cloud = mx_fractal_noise_float(up.mul(6), 5);
      const band = across.mul(5.2).add(cloud.mul(0.45)).pow2().negate().exp();
      // Dark lanes of dust along the middle.
      const dust = smoothstep(0.1, 0.45, mx_fractal_noise_float(up.mul(13).add(5), 5).add(across.add(mx_noise_float(up.mul(5)).mul(0.05)).mul(11).pow2().negate().exp().mul(0.45)));
      const glow = mix(color(0x4a5c96), color(0xc79a86), band.pow(3).mul(0.8)).mul(band).mul(cloud.mul(0.5).add(0.75));
      sky = sky.add(glow.mul(dust.mul(0.72).oneMinus()).mul(0.26).mul(smoothstep(0, 0.25, up.y)).mul(amounts.milkyWay));
    }
    if (effects.includes('aurora')) {
      // Curtains hang in the sky, so the same folds are seen at several heights.
      const slow = time.mul(0.04);
      let glow: THREE.Node<'vec3'> = vec3(0);
      for (let i = 0; i < CURTAIN_LAYERS; i++) {
        const height = i / CURTAIN_LAYERS;
        const flat = up.xz.div(up.y.max(0.02)).mul(1 + height * 0.75).mul(0.42);
        const warp = mx_noise_float(vec3(flat.mul(0.7), slow)).mul(1.3);
        const fold = mx_noise_float(vec3(flat.y.mul(0.9).add(warp), flat.x.mul(0.3), slow.mul(1.5))).abs();
        const rays = mx_noise_float(vec3(flat.x.mul(7).add(warp.mul(6)), slow.mul(8), 2)).mul(0.6).add(0.6).max(0);
        // Worked out here, as Firefox refuses a shader that does this with only fixed numbers.
        const tint = color(new THREE.Color(0x1dff86).lerp(new THREE.Color(0xa03cff), THREE.MathUtils.smoothstep(height, 0.15, 0.95)));
        glow = glow.add(tint.mul(fold.mul(-16).exp()).mul(rays).mul((1 - height) ** 1.3));
      }
      const visible = smoothstep(0.08, 0.26, up.y).mul(smoothstep(0.6, 0.95, up.y).oneMinus());
      sky = sky.add(glow.mul(visible).mul(1.5 / CURTAIN_LAYERS).mul(amounts.aurora));
    }
    material.colorNode = sky;
    return material;
  }

  private createSmoke() {
    const { time, amounts } = this;
    const material = new THREE.SpriteNodeMaterial({ depthWrite: false, fog: false });
    const id = float(instanceIndex);
    const age = varying(id.div(PUFFS).add(time.mul(0.075)).fract());
    const side = hash(id.add(7)).sub(0.5);
    const deep = hash(id.add(91)).sub(0.5);
    const lean = age.mul(age).mul(2.6);
    const curl = sin(age.mul(7).add(time.mul(0.3)).add(side.mul(3))).mul(0.22).mul(age);
    material.positionNode = vec3(
      side.mul(age.mul(1.5).add(0.25)).add(lean).add(curl),
      age.mul(6.5).add(0.9),
      deep.mul(age.mul(1.5).add(0.25)).add(lean.mul(0.35)),
    );
    material.scaleNode = vec2(age.mul(2.5).add(0.55));
    material.rotationNode = hash(id.add(13)).mul(6.28).add(time.mul(side).mul(0.4));
    const middle = uv().sub(0.5).length().mul(2);
    const seed = varying(hash(id.add(43)).mul(50));
    const wisps = mx_fractal_noise_float(vec3(uv().mul(2.6).add(seed), time.mul(0.12).add(seed)), 3).mul(0.9).add(0.55).clamp();
    const fade = smoothstep(0, 0.12, age).mul(age.oneMinus().pow(1.4));
    material.colorNode = mix(vec3(0.75, 0.24, 0.05), vec3(0.055, 0.075, 0.13), smoothstep(0, 0.32, age));
    material.opacityNode = smoothstep(0.1, 1, middle).oneMinus().mul(wisps).mul(fade).mul(0.34).mul(this.fireSize.clamp(0, 1.4)).mul(amounts.smoke).clamp();
    const smoke = new THREE.Sprite(material as unknown as THREE.SpriteMaterial);
    smoke.count = PUFFS;
    smoke.frustumCulled = false;
    return smoke;
  }
}

/**
 * The light that shapes the fire beams. It's too faint to see, as only its shadows matter.
 * The fire's own light is higher up, and burning logs cast no shadow in it.
 */
export function createCoreLight() {
  const core = new THREE.PointLight(0xffffff, 0.0001, 0, 2);
  core.position.y = CORE_HEIGHT;
  core.castShadow = true;
  core.shadow.mapSize.set(512, 512);
  core.shadow.camera.near = 0.02;
  core.shadow.camera.far = 6;
  core.visible = false;
  return core;
}

/** A soft ball of light that always faces the camera. */
function halo(tint: THREE.Color, strength: number, size: number, amount: THREE.UniformNode<'float', number>) {
  const material = new THREE.SpriteNodeMaterial({ depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const fall = uv().sub(0.5).length().mul(2).oneMinus().max(0);
  material.colorNode = uniform(tint).mul(fall.pow(2.6)).mul(strength).mul(amount);
  const sprite = new THREE.Sprite(material as unknown as THREE.SpriteMaterial);
  sprite.scale.setScalar(size);
  return sprite;
}

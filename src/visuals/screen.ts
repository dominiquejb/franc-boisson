import {
  convertToTexture, cubeTexture, dot, exp, float, floor, Fn, getViewPosition, interleavedGradientNoise, Loop, luminance, mix,
  mx_noise_float, pass, rand, rtt, screenCoordinate, screenSize, smoothstep, uniform, uv, vec2, vec3, vec4, viewZToPerspectiveDepth,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import * as THREE from 'three/webgpu';
import type { DrunkView } from '../scene/drunk-view';
import type { Amounts, Effect } from './effects';

type Color = THREE.Node<'vec3'>;

const MIST_TOP = 1.3;
const MIST_STEPS = 10;
/** The beams have faded away this far from the fire. */
const BEAM_REACH = 5;
const BEAM_STEPS = 32;
const NEEDS_DEPTH: Effect[] = ['beams', 'mist', 'shimmer', 'contact', 'rim', 'focus'];

/** The effects laid over the finished picture. Only those switched on are part of it at all. */
export class ScreenEffects {
  private readonly pipeline: THREE.RenderPipeline;
  private readonly scenePass: ReturnType<typeof pass>;
  private readonly time = uniform(0);
  private readonly firelight = uniform(1);
  private readonly focusDistance = uniform(5);
  private readonly fireDistance = uniform(5);
  /** Where the hot air is on the screen, and how big. */
  private readonly hotSpot = uniform(new THREE.Vector3());
  private readonly projectionInverse: THREE.UniformNode<'mat4', THREE.Matrix4>;
  private readonly cameraMatrix: THREE.UniformNode<'mat4', THREE.Matrix4>;
  private readonly eye = uniform(new THREE.Vector3());
  private readonly point = new THREE.Vector3();
  private disposable: { dispose(): void }[] = [];
  private on: ReadonlySet<Effect> = new Set();
  private canBeDrunk = true;
  /** The shadows that the beams were made with. They only exist once they've been drawn. */
  private beamShadows: THREE.Texture | undefined;

  constructor(
    renderer: THREE.WebGPURenderer,
    scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly fire: THREE.PointLight,
    private readonly core: THREE.PointLight,
    private readonly drunkView: DrunkView,
    private readonly amounts: Amounts,
  ) {
    this.pipeline = new THREE.RenderPipeline(renderer);
    this.scenePass = pass(scene, camera);
    this.projectionInverse = uniform(camera.projectionMatrixInverse);
    this.cameraMatrix = uniform(camera.matrixWorld);
    this.build(new Set(), true);
  }

  /** Puts the picture together again from the effects that are on. */
  build(on: ReadonlySet<Effect>, canBeDrunk: boolean) {
    this.on = on;
    this.canBeDrunk = canBeDrunk;
    this.beamShadows = this.core.shadow.map?.depthTexture ?? undefined;
    for (const node of this.disposable) node.dispose();
    this.disposable = [];
    const { amounts, camera, time } = this;
    const image = this.scenePass.getTextureNode();
    // As it would be without any of this.
    if (on.size === 0) {
      this.show(this.drunkView.apply(image).add(this.keep(bloom(image, 0.35, 0.5, 0.85))));
      return;
    }
    const depth = NEEDS_DEPTH.some((name) => on.has(name)) ? this.copyDepth() : undefined;

    let picture: Color = depth && on.has('shimmer') ? this.shimmer(image, depth) : image.rgb;
    if (depth && on.has('contact')) {
      const node = this.keep(ao(depth, null as unknown as THREE.Node, camera));
      node.radius.value = 0.45;
      node.resolutionScale = 0.5;
      const clean = this.keep(denoise(node.getTextureNode(), { depth, camera }));
      const far = getViewPosition(uv(), depth.sample(uv()).r, this.projectionInverse).z.negate();
      const nearby = smoothstep(6, 12, far).oneMinus();
      const dark = (clean as unknown as THREE.Node<'vec4'>).r.pow(amounts.contact.mul(1.6).mul(nearby));
      // Flames and lamps make their own light.
      picture = picture.mul(mix(dark, float(1), smoothstep(0.6, 1.6, luminance(picture))));
    }
    if (depth && on.has('rim')) picture = picture.add(this.rim(depth));
    if (depth && on.has('mist')) picture = this.mist(picture, depth);
    if (depth && on.has('beams') && this.beamShadows) {
      const rough = this.beams(depth);
      // The noise repeats every few pixels, so averaging over that many takes it out.
      let light: THREE.Node<'float'> = float(0);
      for (let i = 0; i < 16; i++) {
        const shift = vec2((i % 4) - 1.5, Math.floor(i / 4) - 1.5).mul(2).div(screenSize);
        light = light.add(rough.sample(uv().add(shift)).r.div(16));
      }
      picture = picture.add(vec3(1, 0.36, 0.09).mul(light).mul(this.firelight).mul(amounts.beams));
    }
    picture = picture.add(this.keep(bloom(image, 0.35, 0.5, 0.85)).rgb);
    if (depth && on.has('focus')) {
      const distance = getViewPosition(uv(), depth.sample(uv()).r, this.projectionInverse).z;
      const node = this.keep(dof(convertToTexture(vec4(picture, 1)), distance, this.focusDistance, 2.6, amounts.focus.mul(2.2)));
      picture = (node as unknown as THREE.Node<'vec4'>).rgb;
    }
    if (on.has('split')) {
      const whole = convertToTexture(vec4(picture, 1));
      const away = uv().sub(0.5).mul(0.013).mul(amounts.split);
      picture = vec3(whole.sample(uv().add(away)).r, whole.sample(uv()).g, whole.sample(uv().sub(away)).b);
    }
    if (on.has('blackout')) {
      const whole = convertToTexture(vec4(picture, 1));
      const size = floor(screenSize.y.div(screenSize.y.div(190).mul(amounts.blackout).max(1)));
      const cells = vec2(floor(size.mul(screenSize.x).div(screenSize.y)), size);
      const chunky = whole.sample(floor(uv().mul(cells)).add(0.5).div(cells)).rgb;
      picture = floor(chunky.max(0).pow(1 / 2.2).mul(14).add(0.5)).div(14).pow(2.2);
    }
    if (on.has('grade')) picture = this.grade(picture);
    if (on.has('vignette')) {
      const corner = uv().sub(0.5).mul(vec2(1.05, 1.15)).length();
      picture = picture.mul(smoothstep(0.32, 0.86, corner).mul(0.75).mul(amounts.vignette).clamp().oneMinus());
    }
    if (on.has('grain')) {
      const noise = rand(uv().add(time.fract())).sub(0.5);
      picture = picture.mul(noise.mul(0.22).mul(amounts.grain).add(1)).add(noise.mul(0.004).mul(amounts.grain)).max(0);
    }
    const whole = vec4(picture, 1);
    this.show(canBeDrunk ? this.drunkView.apply(this.keep(convertToTexture(whole))) : whole);
  }

  private show(picture: THREE.Node<'vec4'>) {
    this.pipeline.outputNode = picture;
    this.pipeline.needsUpdate = true;
  }

  /** Call after moving the camera. `focus` is what stays sharp when the background is blurred. */
  update(delta: number, focus?: THREE.Vector3) {
    const { camera, point } = this;
    this.time.value += delta;
    // About 1 for a normal fire.
    this.firelight.value = Math.min(this.fire.intensity / 13, 2);
    camera.updateMatrixWorld();
    this.eye.value.setFromMatrixPosition(camera.matrixWorld);
    if (focus) this.focusDistance.value = this.eye.value.distanceTo(focus);
    const ahead = -point.set(0, 1.5, 0).applyMatrix4(camera.matrixWorldInverse).z;
    this.fireDistance.value = ahead;
    point.applyMatrix4(camera.projectionMatrix);
    const size = ahead > 0.2 ? camera.projectionMatrix.elements[5] / ahead / 2 : 0;
    this.hotSpot.value.set(point.x * 0.5 + 0.5, 0.5 - point.y * 0.5, size);
  }

  render() {
    this.pipeline.render();
    const shadows = this.core.shadow.map?.depthTexture ?? undefined;
    if (this.on.has('beams') && shadows !== this.beamShadows) this.build(this.on, this.canBeDrunk);
  }

  private keep<T>(node: T) {
    this.disposable.push(node as { dispose(): void });
    return node;
  }

  /** The built-in effects can't read the scene's own depth, as its edges are smoothed. */
  private copyDepth() {
    const depth = this.scenePass.getTextureNode('depth');
    return this.keep(
      rtt(vec4(depth.sample(uv()).r, 0, 0, 1), null, null, {
        type: THREE.FloatType,
        format: THREE.RedFormat,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
      }),
    );
  }

  private shimmer(image: THREE.TextureNode, depth: THREE.TextureNode): Color {
    const { hotSpot, time, amounts } = this;
    const shape = vec2(screenSize.x.div(screenSize.y), 1);
    const from = uv().sub(hotSpot.xy).mul(shape).div(hotSpot.z.max(0.001));
    const heat = from.mul(vec2(1.7, 0.85)).pow2();
    const mask = heat.x.add(heat.y).negate().exp();
    const wave = (seed: number) => mx_noise_float(vec3(from.mul(vec2(6, 4)).add(vec2(seed, time.mul(2.4))), time.mul(0.8)));
    // Leaves alone whatever is in front of the fire, such as the player's hands.
    const seen = getViewPosition(uv(), depth.sample(uv()).r, this.projectionInverse).z.negate();
    const isBehind = smoothstep(-1.2, -0.6, seen.sub(this.fireDistance));
    const shift = vec2(wave(0), wave(9)).mul(mask).mul(isBehind).mul(hotSpot.z).mul(0.02).mul(amounts.shimmer);
    return image.sample(uv().add(shift)).rgb;
  }

  /** Lights edges that face the moon, wherever something much further away is behind them. */
  private rim(depth: THREE.TextureNode): Color {
    const distanceAt = (at: THREE.Node<'vec2'>) => getViewPosition(at, depth.sample(at).r, this.projectionInverse).z.negate();
    const near = distanceAt(uv());
    const step = vec2(-0.0011, -0.0024).mul(vec2(screenSize.y.div(screenSize.x), 1));
    const behind = distanceAt(uv().add(step)).sub(near);
    const edge = smoothstep(0.15, 0.6, behind).mul(smoothstep(5, 9, near).oneMinus());
    return vec3(0.07, 0.12, 0.24).mul(edge).mul(this.amounts.rim);
  }

  /**
   * Walks through the air around the fire and adds up the light in it, leaving out what's
   * in a log's shadow. The built-in version lights the whole forest evenly.
   */
  private beams(depth: THREE.TextureNode) {
    const { eye, core } = this;
    const source = uniform(core.position);
    const { near, far } = core.shadow.camera;
    const shadows = cubeTexture(core.shadow.map!.depthTexture as unknown as THREE.CubeTexture);
    const light = Fn(() => {
      const seen = this.cameraMatrix.mul(vec4(getViewPosition(uv(), depth.sample(uv()).r, this.projectionInverse), 1)).xyz;
      const ray = seen.sub(eye).toVar();
      const length = ray.length().toVar();
      ray.divAssign(length);
      // Where the line of sight enters and leaves the ball of lit air.
      const middle = source.sub(eye).dot(ray).toVar();
      const miss = eye.add(ray.mul(middle)).sub(source).length();
      const half = float(BEAM_REACH ** 2).sub(miss.mul(miss)).max(0).sqrt().toVar();
      const start = middle.sub(half).max(0).toVar();
      const stride = middle.add(half).min(length).sub(start).max(0).div(BEAM_STEPS).toVar();
      const jitter = interleavedGradientNoise(screenCoordinate.xy);
      const sum = float(0).toVar();
      Loop(BEAM_STEPS, ({ i }) => {
        const from = eye.add(ray.mul(start.add(stride.mul(float(i).add(jitter))))).sub(source).toVar();
        const side = from.abs().toVar();
        const reach = side.x.max(side.y).max(side.z).negate();
        const isLit = shadows.sample(from).compare(viewZToPerspectiveDepth(reach, float(near), float(far)).sub(0.002)).r;
        const distance = from.length();
        const fade = distance.div(BEAM_REACH).oneMinus().max(0);
        sum.addAssign(isLit.mul(fade.mul(fade)).div(distance.mul(distance).mul(0.5).add(1)));
      });
      return vec4(sum.mul(stride).mul(0.26), 0, 0, 1);
    });
    const half = this.keep(rtt(light()));
    half.setResolutionScale(0.5);
    return half;
  }

  /** Walks through the lowest layer of air and adds up the mist in it. */
  private mist(picture: Color, depth: THREE.TextureNode): Color {
    const { eye, time, firelight, amounts } = this;
    return Fn(() => {
      const seen = this.cameraMatrix.mul(vec4(getViewPosition(uv(), depth.sample(uv()).r, this.projectionInverse), 1)).xyz;
      const ray = seen.sub(eye).toVar();
      const length = ray.length().toVar();
      ray.divAssign(length);
      const steep = ray.y.abs().max(0.0001).mul(ray.y.lessThan(0).select(-1, 1));
      const [a, b] = [float(MIST_TOP).sub(eye.y).div(steep), eye.y.negate().div(steep)];
      const start = a.min(b).max(0).toVar();
      const end = a.max(b).min(length).min(45).toVar();
      const stride = end.sub(start).max(0).div(MIST_STEPS).toVar();
      const jitter = interleavedGradientNoise(screenCoordinate.xy);
      const light = vec3(0).toVar();
      const clear = float(1).toVar();
      Loop(MIST_STEPS, ({ i }) => {
        const at = eye.add(ray.mul(start.add(stride.mul(float(i).add(jitter)))));
        const patch = mx_noise_float(vec3(at.xz.mul(0.32).add(vec2(time.mul(0.1), 0)), at.y.mul(0.9).sub(time.mul(0.05)))).mul(1.1).add(0.5).clamp();
        const near = dot(at, at);
        // Thin among the trees, or it would glow between the trunks as if there were a clearing behind.
        const open = smoothstep(180, 600, near).mul(0.8).oneMinus();
        // The fire dries the air right around it.
        const thick = patch.mul(open).mul(float(1).sub(at.y.div(MIST_TOP)).clamp().pow(1.5)).mul(smoothstep(1, 16, near)).mul(0.13).mul(amounts.mist);
        const caught = float(1).sub(exp(thick.mul(stride).negate()));
        const glow = vec3(1, 0.4, 0.12).mul(firelight).mul(float(2.2).div(near.add(3)));
        light.addAssign(vec3(0.045, 0.068, 0.13).add(glow).mul(caught).mul(clear));
        clear.mulAssign(caught.oneMinus());
      });
      return picture.mul(clear).add(light);
    })();
  }

  private grade(picture: Color): Color {
    const light = luminance(picture);
    const tint = mix(vec3(0.78, 0.94, 1.3), vec3(1.1, 0.98, 0.9), smoothstep(0.015, 0.35, light));
    const contrast = picture.mul(tint).max(0).div(0.18).pow(1.12).mul(0.18);
    const rich = mix(vec3(luminance(contrast)), contrast, 1.18).max(0);
    return mix(picture, rich, this.amounts.grade);
  }
}

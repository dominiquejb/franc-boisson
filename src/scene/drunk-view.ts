import { cos, float, Fn, If, mix, screenSize, sin, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { glowOf, troubleOf } from '../drunkenness';
import { settings } from '../settings';

const SAMPLES = 16;
/** Both at their worst, as parts of the picture's height. */
const BLUR = 0.009;
const DOUBLE = 0.022;
/** How far the picture stretches and leans over at worst, as parts of its size. */
const STRETCH = 0.07;
const SKEW = 0.09;
const WARMTH = vec3(1.16, 1.03, 0.88);

/** What a drunk player sees: a warm glow at first, then blurry, double and stretched vision. */
export class DrunkView {
  private readonly strength = uniform(0);
  private readonly glow = uniform(0);
  private readonly time = uniform(0);
  private readonly bend = new THREE.Matrix4();
  private isBent = false;

  /** `drunkenness` goes from 0 to 1. */
  update(delta: number, drunkenness: number, camera: THREE.PerspectiveCamera) {
    this.strength.value = troubleOf(drunkenness) * settings.values.drunkEffects;
    this.glow.value = glowOf(drunkenness);
    this.time.value += delta;
    this.stretch(camera);
  }

  /** Bends the camera rather than its picture, so that everything drawn over it still fits. */
  private stretch(camera: THREE.PerspectiveCamera) {
    const strength = this.strength.value;
    if (strength === 0 && !this.isBent) return;
    camera.updateProjectionMatrix();
    this.isBent = strength > 0;
    if (!this.isBent) return;
    const t = this.time.value;
    this.bend.set(
      1 + STRETCH * strength * Math.sin(t * 0.8), SKEW * strength * Math.sin(t * 0.53), 0, 0,
      SKEW * 0.5 * strength * Math.sin(t * 0.67 + 2), 1 + STRETCH * strength * Math.sin(t * 0.8 + 2), 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    );
    camera.projectionMatrix.premultiply(this.bend);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  /** The picture as the player sees it. */
  apply(image: THREE.TextureNode) {
    const { strength, glow, time } = this;
    return Fn(() => {
      const color = vec4(image).toVar();
      // Everyone else doesn't pay for it.
      If(strength.greaterThan(0.001), () => {
        const shape = vec2(screenSize.y.div(screenSize.x), 1);
        // Two pictures, drifting apart and back together.
        const apart = vec2(cos(time.mul(0.7)).mul(0.35).add(0.65), sin(time.mul(1.1)).mul(0.3));
        const shift = apart.mul(shape).mul(strength).mul(DOUBLE);
        // Comes into focus now and then.
        const focus = sin(time.mul(0.9)).mul(0.3).add(0.7);
        const sum = vec4(0).toVar();
        for (let i = 0; i < SAMPLES; i++) {
          // Spread evenly over a disc.
          const radius = Math.sqrt((i + 0.5) / SAMPLES) * BLUR;
          const angle = i * 2.39996;
          const blur = vec2(Math.cos(angle) * radius, Math.sin(angle) * radius).mul(shape).mul(strength).mul(focus);
          const at = uv().add(blur).add(shift.mul(i % 2 ? 1 : -1));
          sum.addAssign(image.sample(at).level(float(0)));
        }
        color.assign(sum.div(SAMPLES));
      });
      return vec4(color.rgb.mul(mix(vec3(1), WARMTH, glow)), color.a);
    })();
  }
}

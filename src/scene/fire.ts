import * as THREE from 'three/webgpu';
import {
  color,
  float,
  mix,
  mx_fractal_noise_float,
  smoothstep,
  uniform,
  uv,
  vec3,
} from 'three/tsl';

const EMBERS = 70;
const SPARKS = 160;
/** A jump in flare bigger than this throws up sparks. */
const SPARK_THRESHOLD = 0.15;

/** Flames, embers and the light they give off. */
export class Fire extends THREE.Group {
  private readonly light = new THREE.PointLight(0xffb068, 1, 0, 1.7);
  private readonly fill = new THREE.PointLight(0xff7a30, 1, 6, 1.6);
  private readonly flames: THREE.Mesh[] = [];
  private readonly embers: THREE.InstancedMesh;
  private readonly ember = new THREE.Object3D();
  /** Runs slower than real time while the tower is frozen. */
  private readonly clock = uniform(0);
  private readonly coalHeat = uniform(1);
  private readonly sparks: THREE.InstancedMesh;
  private readonly sparkState = Array.from({ length: SPARKS }, () => ({
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    life: 0,
  }));
  private nextSpark = 0;
  private lastFlare = 0;

  /** Shared with burning logs, so carrying one looks like the fire itself. */
  get flameMaterial() {
    return this.flames[1].material as THREE.Material;
  }

  constructor() {
    super();
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(1024, 1024);
    this.light.shadow.camera.near = 0.1;
    this.light.shadow.camera.far = 25;
    this.light.shadow.bias = -0.004;
    this.light.shadow.normalBias = 0.03;
    this.light.shadow.radius = 5;
    this.fill.position.y = 0.3;
    this.add(this.light, this.fill);

    // A few overlapping flames, each with its own shape and rhythm.
    for (const [x, z, width, height, seed] of [
      [0, -0.12, 0.9, 1.3, 0],
      [-0.24, 0.0, 0.55, 0.85, 7.3],
      [0.24, 0.02, 0.5, 0.75, 13.1],
    ]) {
      const flame = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0),
        createFlameMaterial(seed, this.clock),
      );
      flame.position.set(x, 0.06, z);
      this.flames.push(flame);
      this.add(flame);
    }

    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.9, 0.12) });
    this.embers = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.008), glow, EMBERS);
    this.embers.frustumCulled = false;
    this.add(this.embers);

    this.sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.011), glow, SPARKS);
    this.sparks.frustumCulled = false;
    this.add(this.sparks);

    const coals = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 24).rotateX(-Math.PI / 2),
      createCoalMaterial(this.coalHeat, this.clock),
    );
    coals.position.y = 0.015;
    this.add(coals);
  }

  /** `level` is the sustained size of the fire, `flare` a brief burst on top. */
  update(delta: number, level: number, flare: number, camera: THREE.Camera) {
    this.clock.value += delta;
    const seconds = this.clock.value;
    const size = level + flare * 0.5;
    // Incommensurate sines read as flicker without strobing.
    const flicker =
      1 +
      0.07 * Math.sin(seconds * 9.1) +
      0.05 * Math.sin(seconds * 15.7 + 1) +
      0.04 * Math.sin(seconds * 27.3 + 2);
    this.light.intensity = 13 * size * flicker;
    this.fill.intensity = 1.5 * size * flicker;
    this.light.position.set(
      0.05 * Math.sin(seconds * 5.3),
      0.7 + 0.15 * size + 0.05 * Math.sin(seconds * 7.9),
      0.05 * Math.sin(seconds * 6.1 + 2),
    );

    this.coalHeat.value = 0.7 + 0.7 * size;

    const flameHeight = 0.25 + 0.75 * size;
    const flameWidth = 0.55 + 0.45 * Math.min(size, 1.7);
    for (const flame of this.flames) {
      flame.scale.set(flameWidth, flameHeight, 1);
      flame.rotation.y = Math.atan2(
        camera.position.x - flame.position.x,
        camera.position.z - flame.position.z,
      );
    }

    for (let i = 0; i < EMBERS; i++) {
      const phase = i * 0.618;
      const life = (seconds * (0.18 + 0.12 * (phase % 1)) + phase * 3) % 1;
      const angle = i * 2.4 + life * 2 * Math.sin(i);
      const spread = 0.12 + life * (0.25 + 0.35 * ((i * 0.37) % 1));
      this.ember.position.set(
        Math.cos(angle) * spread + 0.1 * Math.sin(seconds * 2 + i),
        0.2 + life * 2.8 * Math.min(1.2, 0.4 + 0.6 * level),
        Math.sin(angle) * spread,
      );
      this.ember.scale.setScalar(1 - life);
      this.ember.updateMatrix();
      this.embers.setMatrixAt(i, this.ember.matrix);
    }
    this.embers.instanceMatrix.needsUpdate = true;

    const jump = flare - this.lastFlare;
    this.lastFlare = flare;
    if (jump > SPARK_THRESHOLD) this.burst(Math.round(jump * 110));
    this.updateSparks(delta);
  }

  private burst(count: number) {
    for (let i = 0; i < count; i++) {
      const spark = this.sparkState[this.nextSpark++ % SPARKS];
      const angle = Math.random() * Math.PI * 2;
      const outward = Math.random() * 1.1;
      spark.position.set(Math.cos(angle) * 0.2, 0.3, Math.sin(angle) * 0.2);
      spark.velocity.set(
        Math.cos(angle) * outward,
        1.8 + Math.random() * 2.6,
        Math.sin(angle) * outward,
      );
      spark.life = 0.7 + Math.random() * 0.9;
    }
  }

  private updateSparks(delta: number) {
    this.sparkState.forEach((spark, i) => {
      spark.life = Math.max(0, spark.life - delta);
      // Hot air holds them up, so they fall slower than they should.
      spark.velocity.y -= 2.4 * delta;
      spark.velocity.multiplyScalar(Math.exp(-0.7 * delta));
      spark.position.addScaledVector(spark.velocity, delta);
      this.ember.position.copy(spark.position);
      this.ember.scale.setScalar(Math.min(1, spark.life * 2));
      this.ember.updateMatrix();
      this.sparks.setMatrixAt(i, this.ember.matrix);
    });
    this.sparks.instanceMatrix.needsUpdate = true;
  }
}

type Float = THREE.Node<'float'>;

function createFlameMaterial(seed: number, time: Float) {
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const height = uv().y;
  const rising = vec3(uv().x.mul(3).add(seed), height.mul(2.2).sub(time.mul(1.7)), time.mul(0.5));
  const noise = mx_fractal_noise_float(rising, 3);
  // Sway grows with height while the base stays anchored to the wood.
  const across = uv().x.sub(0.5).add(noise.mul(0.22).mul(height)).abs().mul(2);
  const width = smoothstep(0, 0.16, height).mul(float(1).sub(height).pow(0.75)).mul(0.8);
  const body = width.sub(across).add(noise.mul(0.22).mul(height.add(0.3)));
  const heat = smoothstep(0, 0.55, body);
  const hot = mix(color(0xff3a06), color(0xffc14a), smoothstep(0.25, 0.95, heat));
  material.colorNode = hot.mul(heat);
  // Thin enough to see the tower through.
  material.opacityNode = heat.mul(0.5);
  return material;
}

function createCoalMaterial(heat: Float, time: Float) {
  const material = new THREE.MeshBasicNodeMaterial();
  const noise = mx_fractal_noise_float(vec3(uv().mul(9), time.mul(0.25)), 3);
  material.colorNode = mix(color(0x120604), color(0xff4a0c), smoothstep(-0.05, 0.5, noise)).mul(heat);
  return material;
}

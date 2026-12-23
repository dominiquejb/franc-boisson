import * as THREE from 'three/webgpu';
import {
  color,
  float,
  mix,
  mx_fractal_noise_float,
  smoothstep,
  time,
  uv,
  vec3,
} from 'three/tsl';

const EMBERS = 70;

/** Flames, embers and the light they give off. */
export class Fire extends THREE.Group {
  private readonly light = new THREE.PointLight(0xffb068, 1, 0, 1.7);
  private readonly fill = new THREE.PointLight(0xff7a30, 1, 6, 1.6);
  private readonly flames: THREE.Mesh[] = [];
  private readonly embers: THREE.InstancedMesh;
  private readonly ember = new THREE.Object3D();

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
      [0, 0, 1.0, 1.45, 0],
      [-0.16, 0.1, 0.7, 1.0, 7.3],
      [0.17, 0.08, 0.65, 0.9, 13.1],
    ]) {
      const flame = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0),
        createFlameMaterial(seed),
      );
      flame.position.set(x, 0.06, z);
      this.flames.push(flame);
      this.add(flame);
    }

    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.9, 0.12) });
    this.embers = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.008), glow, EMBERS);
    this.embers.frustumCulled = false;
    this.add(this.embers);

    const coals = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 24).rotateX(-Math.PI / 2),
      createCoalMaterial(),
    );
    coals.position.y = 0.015;
    this.add(coals);
  }

  update(seconds: number, camera: THREE.Camera) {
    // Incommensurate sines read as flicker without strobing.
    const flicker =
      1 +
      0.07 * Math.sin(seconds * 9.1) +
      0.05 * Math.sin(seconds * 15.7 + 1) +
      0.04 * Math.sin(seconds * 27.3 + 2);
    this.light.intensity = 13 * flicker;
    this.fill.intensity = 1.5 * flicker;
    this.light.position.set(
      0.05 * Math.sin(seconds * 5.3),
      0.85 + 0.05 * Math.sin(seconds * 7.9),
      0.05 * Math.sin(seconds * 6.1 + 2),
    );

    for (const flame of this.flames) {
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
        0.2 + life * 2.8,
        Math.sin(angle) * spread,
      );
      this.ember.scale.setScalar(1 - life);
      this.ember.updateMatrix();
      this.embers.setMatrixAt(i, this.ember.matrix);
    }
    this.embers.instanceMatrix.needsUpdate = true;
  }
}

function createFlameMaterial(seed: number) {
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
  material.colorNode = hot.mul(heat.mul(1.5));
  material.opacityNode = heat;
  return material;
}

function createCoalMaterial() {
  const material = new THREE.MeshBasicNodeMaterial();
  const noise = mx_fractal_noise_float(vec3(uv().mul(9), time.mul(0.25)), 3);
  material.colorNode = mix(color(0x120604), color(0xff4a0c), smoothstep(-0.05, 0.5, noise)).mul(1.4);
  return material;
}

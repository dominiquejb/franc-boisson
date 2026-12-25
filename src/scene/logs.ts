import * as THREE from 'three/webgpu';
import { attribute, int, positionGeometry, select, uniformArray, varying, vec3, vec4 } from 'three/tsl';
import type { Game } from '../wasm/game';

/** Bark, split face and end grain, matching `Surface` in the Rust core. */
const SURFACE_COLORS = [0x5a3f2a, 0xc08a52, 0xd9ab72].map((hex) => new THREE.Color(hex));

/** Offsets into the per-log state written by crates/wasm. */
const SCALE = 7;
const HEAT = 8;
const BURNED = 9;
const BURNING = 10;

const HIGHLIGHT = new THREE.Color(0xff9a4a).multiplyScalar(0.18);
const EMBER = new THREE.Color(0xff5a14);
const CHAR = 0.07;
const MAX_LOG_FLAMES = 8;

/** Far below the ground, where a shadow does no harm. */
const NOWHERE = vec3(0, -1000, 0);

/**
 * All logs, drawn in one go, as each separate mesh costs the processor time in every
 * frame. Shapes come from the simulation, as do their poses.
 */
export class Logs extends THREE.Group {
  private state = new Float32Array();
  private readonly stride: number;
  private highlighted: number | undefined;
  private readonly flames: THREE.Mesh[] = [];
  private readonly poses: THREE.Object3D[] = [];
  readonly mesh: THREE.Mesh;
  /** In the shader: a log's glow, then how charred it is, from 1 down to 0.07. */
  readonly look: THREE.Node<'vec4'>;
  /** For each log: where it is, then its glow, with how charred it is last. */
  private readonly places: THREE.Matrix4[] = [];
  private readonly looks: THREE.Vector4[] = [];
  /** 1 for logs that cast a shadow. */
  private readonly shadows: number[] = [];
  private readonly glow = new THREE.Color();

  constructor(
    private readonly game: Game,
    private readonly memory: WebAssembly.Memory,
    flameMaterial: THREE.Material,
  ) {
    super();
    this.stride = game.log_stride();
    for (let i = 0; i < game.log_count(); i++) {
      this.poses.push(new THREE.Object3D());
      this.places.push(new THREE.Matrix4());
      this.looks.push(new THREE.Vector4());
      this.shadows.push(1);
    }
    const { material, look } = createMaterial(this.places, this.looks, this.shadows);
    this.look = look;
    this.mesh = new THREE.Mesh(createGeometry(game), material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // They move without the mesh knowing.
    this.mesh.frustumCulled = false;
    this.add(this.mesh);

    const flame = new THREE.PlaneGeometry(0.42, 0.55).translate(0, 0.24, 0);
    for (let i = 0; i < MAX_LOG_FLAMES; i++) {
      const mesh = new THREE.Mesh(flame, flameMaterial);
      mesh.visible = false;
      this.flames.push(mesh);
      this.add(mesh);
    }
  }

  poseOf(log: number): THREE.Object3D {
    return this.poses[log];
  }

  /** Picks up the new log shapes after the game restarts. */
  rebuild() {
    this.mesh.geometry.dispose();
    this.mesh.geometry = createGeometry(this.game);
  }

  update(seconds: number, camera: THREE.Camera) {
    // Growing wasm memory detaches existing views, so check for a new buffer.
    if (this.state.buffer !== this.memory.buffer) {
      this.state = new Float32Array(
        this.memory.buffer,
        this.game.log_state_ptr(),
        this.poses.length * this.stride,
      );
    }
    let flamesUsed = 0;
    this.poses.forEach((pose, i) => {
      const at = i * this.stride;
      const scale = this.state[at + SCALE];
      pose.position.fromArray(this.state, at);
      pose.quaternion.fromArray(this.state, at + 3);
      // Shrunk to nothing once it has burned away.
      pose.scale.setScalar(scale);
      this.places[i].compose(pose.position, pose.quaternion, pose.scale);
      if (scale <= 0) return;

      // Wood blackens as it heats up and stays black, even after going out.
      const heat = this.state[at + HEAT];
      const burned = this.state[at + BURNED];
      const charred = Math.max(heat * 0.8, Math.min(1, burned * 12));
      const pulse = 0.8 + 0.2 * Math.sin(seconds * 3.1 + i * 1.7);
      const glow = this.glow.copy(EMBER).multiplyScalar(0.12 * heat * heat * pulse);
      if (i === this.highlighted) glow.add(HIGHLIGHT);
      this.looks[i].set(glow.r, glow.g, glow.b, THREE.MathUtils.lerp(1, CHAR, charred));
      // A hot log surrounds the firelight, so its shadow would smother it.
      this.shadows[i] = heat < 0.4 ? 1 : 0;

      if (this.state[at + BURNING] && flamesUsed < this.flames.length) {
        const flame = this.flames[flamesUsed++];
        flame.position.copy(pose.position);
        flame.scale.setScalar(heat * (0.5 + 0.5 * scale));
        flame.rotation.y = Math.atan2(
          camera.position.x - pose.position.x,
          camera.position.z - pose.position.z,
        );
      }
    });
    this.flames.forEach((flame, i) => {
      flame.visible = i < flamesUsed;
    });
  }

  highlight(log: number | undefined) {
    this.highlighted = log;
  }
}

/** Moves and colours each log by the number stored in its corners. The lists stay in use. */
function createMaterial(places: THREE.Matrix4[], looks: THREE.Vector4[], shadows: number[]) {
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, flatShading: true });
  const log = int(attribute<'float'>('log', 'float'));
  const at = uniformArray<'mat4'>(places, 'mat4').element(log).mul(vec4(positionGeometry, 1)).xyz;
  const look = varying(uniformArray<'vec4'>(looks, 'vec4').element(log));
  material.positionNode = at;
  material.castShadowPositionNode = select(uniformArray<'float'>(shadows, 'float').element(log).greaterThan(0.5), at, NOWHERE);
  material.colorNode = attribute<'vec3'>('color', 'vec3').mul(look.w);
  material.emissiveNode = look.xyz;
  return { material, look };
}

/** The shapes of all logs, each around its own origin. */
function createGeometry(game: Game) {
  const shapes = Array.from({ length: game.log_count() }, (_, log) => game.log_positions(log));
  const length = shapes.reduce((sum, shape) => sum + shape.length, 0);
  const positions = new Float32Array(length);
  const colors = new Float32Array(length);
  const logs = new Float32Array(length / 3);
  let at = 0;
  shapes.forEach((shape, log) => {
    positions.set(shape, at);
    logs.fill(log, at / 3, (at + shape.length) / 3);
    const shade = 0.85 + 0.3 * ((log * 0.618) % 1);
    game.log_surfaces(log).forEach((surface, triangle) => {
      const { r, g, b } = SURFACE_COLORS[surface];
      for (let corner = 0; corner < 3; corner++) {
        colors.set([r * shade, g * shade, b * shade], at + (triangle * 3 + corner) * 3);
      }
    });
    at += shape.length;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('log', new THREE.BufferAttribute(logs, 1));
  geometry.computeVertexNormals();
  return geometry;
}

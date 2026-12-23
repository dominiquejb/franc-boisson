import * as THREE from 'three/webgpu';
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

/** One mesh per log. Shapes come from the simulation, as do their poses. */
export class Logs extends THREE.Group {
  private state = new Float32Array();
  private readonly stride: number;
  private highlighted: number | undefined;
  private readonly flames: THREE.Mesh[] = [];
  private readonly meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];

  constructor(
    private readonly game: Game,
    private readonly memory: WebAssembly.Memory,
    flameMaterial: THREE.Material,
  ) {
    super();
    this.stride = game.log_stride();
    for (let i = 0; i < game.log_count(); i++) {
      // Each log owns its material so it can be highlighted alone.
      const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        flatShading: true,
        emissive: 0x000000,
      });
      const mesh = new THREE.Mesh(createGeometry(game, i), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.meshes.push(mesh);
      this.add(mesh);
    }
    const flame = new THREE.PlaneGeometry(0.42, 0.55).translate(0, 0.24, 0);
    for (let i = 0; i < MAX_LOG_FLAMES; i++) {
      const mesh = new THREE.Mesh(flame, flameMaterial);
      mesh.visible = false;
      this.flames.push(mesh);
      this.add(mesh);
    }
  }

  poseOf(log: number): THREE.Object3D {
    return this.meshes[log];
  }

  /** Picks up the new log shapes after the game restarts. */
  rebuild() {
    this.meshes.forEach((mesh, i) => {
      mesh.geometry.dispose();
      mesh.geometry = createGeometry(this.game, i);
    });
  }

  update(seconds: number, camera: THREE.Camera) {
    // Growing wasm memory detaches existing views, so check for a new buffer.
    if (this.state.buffer !== this.memory.buffer) {
      this.state = new Float32Array(
        this.memory.buffer,
        this.game.log_state_ptr(),
        this.meshes.length * this.stride,
      );
    }
    let flamesUsed = 0;
    this.meshes.forEach((mesh, i) => {
      const at = i * this.stride;
      const scale = this.state[at + SCALE];
      mesh.visible = scale > 0;
      if (!mesh.visible) return;
      mesh.position.fromArray(this.state, at);
      mesh.quaternion.fromArray(this.state, at + 3);
      mesh.scale.setScalar(scale);

      // Wood blackens as it heats up and stays black, even after going out.
      const heat = this.state[at + HEAT];
      const burned = this.state[at + BURNED];
      const charred = Math.max(heat * 0.8, Math.min(1, burned * 12));
      const { color, emissive } = mesh.material;
      color.setScalar(THREE.MathUtils.lerp(1, CHAR, charred));
      const pulse = 0.8 + 0.2 * Math.sin(seconds * 3.1 + i * 1.7);
      emissive.copy(EMBER).multiplyScalar(0.12 * heat * heat * pulse);
      if (i === this.highlighted) emissive.add(HIGHLIGHT);
      // A hot log surrounds the firelight, so its shadow would smother it.
      mesh.castShadow = heat < 0.4;

      if (this.state[at + BURNING] && flamesUsed < this.flames.length) {
        const flame = this.flames[flamesUsed++];
        flame.position.copy(mesh.position);
        flame.scale.setScalar(heat * (0.5 + 0.5 * scale));
        flame.rotation.y = Math.atan2(
          camera.position.x - mesh.position.x,
          camera.position.z - mesh.position.z,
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

function createGeometry(game: Game, log: number) {
  const positions = game.log_positions(log);
  const colors = new Float32Array(positions.length);
  const shade = 0.85 + 0.3 * ((log * 0.618) % 1);
  game.log_surfaces(log).forEach((surface, triangle) => {
    const { r, g, b } = SURFACE_COLORS[surface];
    for (let corner = 0; corner < 3; corner++) {
      colors.set([r * shade, g * shade, b * shade], (triangle * 3 + corner) * 3);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

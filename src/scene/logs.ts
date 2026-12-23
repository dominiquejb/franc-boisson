import * as THREE from 'three/webgpu';
import type { Game } from '../wasm/game';

/** Bark, split face and end grain, matching `Surface` in the Rust core. */
const SURFACE_COLORS = [0x5a3f2a, 0xc08a52, 0xd9ab72].map((hex) => new THREE.Color(hex));

/** One mesh per log. Shapes come from the simulation, as do their poses. */
export class Logs extends THREE.Group {
  private transforms = new Float32Array();
  private readonly meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];

  constructor(
    private readonly game: Game,
    private readonly memory: WebAssembly.Memory,
  ) {
    super();
    for (let i = 0; i < game.log_count(); i++) {
      // Each log owns its material so it can be highlighted alone.
      const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        flatShading: true,
        emissive: 0xff9a4a,
        emissiveIntensity: 0,
      });
      const mesh = new THREE.Mesh(createGeometry(game, i), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.meshes.push(mesh);
      this.add(mesh);
    }
  }

  update() {
    // Growing wasm memory detaches existing views, so check for a new buffer.
    if (this.transforms.buffer !== this.memory.buffer) {
      this.transforms = new Float32Array(
        this.memory.buffer,
        this.game.transforms_ptr(),
        this.meshes.length * 7,
      );
    }
    this.meshes.forEach((mesh, i) => {
      mesh.position.fromArray(this.transforms, i * 7);
      mesh.quaternion.fromArray(this.transforms, i * 7 + 3);
    });
  }

  highlight(log: number | undefined) {
    this.meshes.forEach((mesh, i) => {
      mesh.material.emissiveIntensity = i === log ? 0.18 : 0;
    });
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

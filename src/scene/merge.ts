import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Plain = THREE.MeshStandardMaterial;

/** Whether a material is nothing but a colour that reacts to light. */
function isPlain(material: Plain) {
  const isLit = material.type === 'MeshStandardMaterial' || material.type === 'MeshLambertMaterial';
  const glows = material.emissive.getHex() !== 0;
  return isLit && !material.map && !material.envMap && !material.vertexColors && !glows;
}

/** What has to match for two meshes to be drawn as one. */
function kindOf(mesh: THREE.Mesh) {
  const material = mesh.material as Plain;
  const { type, side, shadowSide, flatShading, roughness, metalness, uuid } = material;
  const look = material.color && material.emissive && isPlain(material)
    ? [type, side, shadowSide, flatShading, roughness, metalness]
    : [uuid];
  return [...look, mesh.castShadow, mesh.receiveShadow].join();
}

/**
 * Draws everything in a group that never moves in as few goes as possible, as each mesh
 * costs the processor time in every frame.
 */
export function mergeFixed(group: THREE.Object3D) {
  group.updateMatrixWorld(true);
  const toGroup = group.matrixWorld.clone().invert();
  const kinds = new Map<string, THREE.Mesh[]>();
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    const kind = kindOf(mesh);
    kinds.set(kind, [...(kinds.get(kind) ?? []), mesh]);
  });
  for (const meshes of kinds.values()) {
    if (meshes.length < 2) continue;
    const isMixed = meshes.some(({ material }) => material !== meshes[0].material);
    const parts = meshes.map((mesh) => {
      const part = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const name of Object.keys(part.attributes)) {
        if (name !== 'position' && name !== 'normal') part.deleteAttribute(name);
      }
      if (isMixed) paint(part, (mesh.material as Plain).color);
      return part.applyMatrix4(toGroup.clone().multiply(mesh.matrixWorld));
    });
    const [{ castShadow, receiveShadow }] = meshes;
    let material = meshes[0].material as Plain;
    if (isMixed) {
      material = material.clone();
      material.color.set(0xffffff);
      material.vertexColors = true;
    }
    const merged = new THREE.Mesh(mergeGeometries(parts), material);
    Object.assign(merged, { castShadow, receiveShadow });
    for (const mesh of meshes) mesh.removeFromParent();
    group.add(merged);
  }
}

/** Moves a material's colour into the shape itself. */
export function paint(geometry: THREE.BufferGeometry, { r, g, b }: THREE.Color) {
  const colors = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

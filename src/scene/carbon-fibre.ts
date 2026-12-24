import * as THREE from 'three/webgpu';
import { color, floor, fract, fwidth, max, mix, mod, positionLocal, smoothstep, step, vec2 } from 'three/tsl';

/**
 * Glossy black twill, woven in the part's own space so it needs no texture
 * coordinates. It suits parts that run along X. `tow` is the width of one bundle of
 * fibres, in metres: larger than life, so the weave can be seen.
 */
export function createCarbonFibre(tow: number): THREE.Material {
  const material = new THREE.MeshPhysicalNodeMaterial({
    roughness: 0.42,
    metalness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    flatShading: true,
  });
  const at = vec2(positionLocal.x, positionLocal.y.sub(positionLocal.z)).div(tow);
  const cell = floor(at);
  const inside = fract(at).sub(0.5).abs().mul(2);
  // Each bundle goes over two and under two, one step along from its neighbour.
  const isLengthways = step(2, mod(cell.x.add(cell.y), 4));
  // Rounded across its width, so darker at the edges.
  const edge = mix(inside.y, inside.x, isLengthways).pow(3).mul(0.7).oneMinus();
  const weave = mix(color(0x0c0d0f), color(0x4a4e55), isLengthways).mul(edge);
  // From afar the weave is finer than a pixel and would shimmer.
  const blur = smoothstep(0.35, 1, max(fwidth(at.x), fwidth(at.y)));
  material.colorNode = mix(weave, color(0x24262a), blur);
  return material;
}

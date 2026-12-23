import * as THREE from 'three/webgpu';
import { color, mix, normalize, positionLocal, smoothstep } from 'three/tsl';
import { seededRandom } from './random';

const HORIZON = 0x1a2b52;
const ZENITH = 0x040815;
const DISTANCE = 90;

/** Night sky with stars and a crescent moon. */
export function createSky(): THREE.Group {
  const sky = new THREE.Group();
  sky.add(createDome(), createStars(), createMoon());
  return sky;
}

function createDome() {
  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const height = normalize(positionLocal).y;
  material.colorNode = mix(color(HORIZON), color(ZENITH), smoothstep(0, 0.6, height));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(DISTANCE + 5, 32, 16), material);
  dome.renderOrder = -1;
  return dome;
}

function createStars() {
  const random = seededRandom(11);
  const count = 1100;
  // Small quads rather than points, which WebGPU always draws one pixel wide.
  const stars = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 5),
    new THREE.MeshBasicMaterial({ fog: false }),
    count,
  );
  const star = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const height = random(0.02, 1);
    const angle = random(0, Math.PI * 2);
    const flat = Math.sqrt(1 - height * height);
    star.position
      .set(Math.cos(angle) * flat, height, Math.sin(angle) * flat)
      .multiplyScalar(DISTANCE);
    star.lookAt(0, 0, 0);
    // Mostly faint, with a few bright ones.
    const brightness = random() ** 4;
    star.scale.setScalar(0.06 + brightness * 0.14);
    star.updateMatrix();
    stars.setMatrixAt(i, star.matrix);
    stars.setColorAt(
      i,
      tint.setHSL(random() < 0.3 ? 0.09 : 0.6, 0.5, 0.8).multiplyScalar(0.35 + brightness),
    );
  }
  stars.frustumCulled = false;
  return stars;
}

function createMoon() {
  const radius = 3;
  // The lit limb is half a circle; the terminator is a shallower curve back.
  const crescent = new THREE.Shape();
  crescent.absarc(0, 0, radius, -Math.PI / 2, Math.PI / 2, false);
  crescent.absellipse(0, 0, radius * 0.62, radius, Math.PI / 2, -Math.PI / 2, true, 0);
  const moon = new THREE.Mesh(
    new THREE.ShapeGeometry(crescent, 48),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1d0), fog: false }),
  );
  moon.position.setFromSphericalCoords(
    DISTANCE - 2,
    THREE.MathUtils.degToRad(90 - 19.5),
    THREE.MathUtils.degToRad(180 + 21),
  );
  moon.lookAt(0, 0, 0);
  moon.rotateZ(0.45);
  return moon;
}

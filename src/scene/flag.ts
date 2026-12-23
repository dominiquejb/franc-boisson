import * as THREE from 'three/webgpu';
import { positionLocal, sin, texture, time, vec3 } from 'three/tsl';

const POLE_HEIGHT = 6.4;
const FLAG = { width: 2.7, height: 1.8 };

/** A pole planted in the ground, flying the Québec flag towards -X. */
export function createFlagpole(): THREE.Group {
  const metal = new THREE.MeshLambertMaterial({ color: 0xb8bcc2, flatShading: true });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, POLE_HEIGHT, 7), metal);
  pole.position.y = POLE_HEIGHT / 2;
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09), metal);
  ball.position.y = POLE_HEIGHT + 0.06;
  const flag = createFlag();
  flag.position.y = POLE_HEIGHT - FLAG.height / 2 - 0.12;
  return new THREE.Group().add(pole, ball, flag);
}

function createFlag() {
  const cloth = texture(drawFlag());
  const material = new THREE.MeshLambertNodeMaterial({
    side: THREE.DoubleSide,
    flatShading: true,
  });
  material.colorNode = cloth;
  // It hangs above every light, so it needs a little glow to be readable.
  material.emissiveNode = cloth.rgb.mul(0.22);
  // Ripples run out from the pole and grow towards the loose end.
  const out = positionLocal.x.negate();
  const ripple = sin(out.mul(3.2).sub(time.mul(2.6)).add(positionLocal.y.mul(0.7)));
  material.positionNode = positionLocal.add(vec3(0, out.mul(out).mul(-0.02), ripple.mul(out).mul(0.07)));

  const geometry = new THREE.PlaneGeometry(FLAG.width, FLAG.height, 12, 3);
  return new THREE.Mesh(geometry.translate(-FLAG.width / 2, 0, 0), material);
}

/** White cross on blue with an upright fleur-de-lis in each corner. */
function drawFlag() {
  const height = 512;
  const width = (height * 3) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#003da5';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#ffffff';
  const cross = height / 5;
  ctx.fillRect((width - cross) / 2, 0, cross, height);
  ctx.fillRect(0, (height - cross) / 2, width, cross);

  const corner = { width: (width - cross) / 2, height: (height - cross) / 2 };
  const lily = fleurDeLis();
  for (const x of [corner.width / 2, width - corner.width / 2]) {
    for (const y of [corner.height / 2, height - corner.height / 2]) {
      const size = corner.height * 0.84;
      ctx.setTransform(size, 0, 0, size, x, y);
      ctx.fill(lily);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** One unit tall and centred on the origin, Y down. */
function fleurDeLis() {
  const half = new Path2D(
    // Half of the middle petal, the band and the stem.
    'M0 -.5 C.13 -.34 .18 -.16 .07 .1 L.22 .1 L.22 .18 L.07 .18 C.09 .3 .06 .42 0 .5 Z ' +
      // Side petal, curling outwards.
      'M.1 .1 C.1 -.12 .2 -.28 .33 -.25 C.47 -.21 .47 .02 .31 .05 C.35 -.05 .3 -.11 .25 -.07 C.19 -.02 .2 .05 .2 .1 Z ' +
      // Small foot below the band.
      'M.09 .18 C.12 .25 .19 .27 .27 .22 C.26 .35 .13 .39 .07 .28 Z',
  );
  const whole = new Path2D(half);
  whole.addPath(half, new DOMMatrix([-1, 0, 0, 1, 0, 0]));
  return whole;
}

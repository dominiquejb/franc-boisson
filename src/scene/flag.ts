import * as THREE from 'three/webgpu';
import { cos, float, positionGeometry, sin, texture, time, vec3 } from 'three/tsl';

const POLE_HEIGHT = 4.7;
const FLAG = { width: 1.8, height: 1.2 };

/** A pole planted in the ground, flying the Québec flag towards -X. */
export function createFlagpole(): THREE.Group {
  const metal = new THREE.MeshLambertMaterial({ color: 0x70747a, flatShading: true });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, POLE_HEIGHT, 7), metal);
  pole.position.y = POLE_HEIGHT / 2;
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06), metal);
  ball.position.y = POLE_HEIGHT + 0.06;
  const flag = createFlag();
  flag.position.y = POLE_HEIGHT - FLAG.height / 2 - 0.12;
  const flagpole = new THREE.Group().add(pole, ball, flag);
  // Nobody has straightened it in years.
  flagpole.rotation.set(0.02, 0, 0.03);
  return flagpole;
}

function createFlag() {
  const cloth = texture(drawFlag());
  const material = new THREE.MeshLambertNodeMaterial({
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const { position, shade } = hangInBreeze();
  material.positionNode = position;
  // Darkened so the white only just shows against the night.
  material.colorNode = cloth.rgb.mul(0.4).mul(shade);

  const geometry = new THREE.PlaneGeometry(FLAG.width, FLAG.height, 18, 6);
  const flag = new THREE.Mesh(geometry.translate(-FLAG.width / 2, 0, 0), material);
  // The shader moves the cloth outside the bounds of the flat shape.
  flag.frustumCulled = false;
  return flag;
}

/** Bends the flat cloth so it sags from the pole in a light, uneven breeze. */
function hangInBreeze() {
  const { x, y } = positionGeometry;
  const out = x.negate().div(FLAG.width);
  const low = float(0.5).sub(y.div(FLAG.height));
  // Two slow waves, so that the gusts don't look regular.
  const lull = sin(time.mul(0.45)).mul(0.07).add(sin(time.mul(1.07)).mul(0.04));
  // Folds lean diagonally and deepen away from the pole.
  const loose = out.pow(0.7);
  const phase = out.mul(9).add(low.mul(1.8)).sub(time.mul(1.6));
  const fold = sin(phase).mul(loose);
  const flutter = sin(out.mul(17).sub(low.mul(3)).sub(time.mul(2.9))).mul(loose);

  // The cloth falls quickly at first, then levels out. Its lower part hangs
  // back towards the pole.
  const reach = out.mul(low.mul(-0.16).add(0.84).sub(lull.mul(0.5)));
  const drop = out.mul(float(1.5).sub(out.mul(0.5))).mul(lull.add(0.33));
  const position = vec3(
    reach.mul(-FLAG.width).add(fold.mul(0.05)),
    y.sub(drop.mul(FLAG.width)).add(fold.mul(0.055)).add(flutter.mul(0.015)),
    fold.mul(0.14).add(flutter.mul(0.03)),
  );
  // The scene's lights are too weak here to bring out the folds.
  const shade = cos(phase).mul(loose).mul(0.45).add(1);
  return { position, shade };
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

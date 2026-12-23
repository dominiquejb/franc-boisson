import * as THREE from 'three/webgpu';
import { positionGeometry, select, sin, texture, time, vec3 } from 'three/tsl';

const POLE_LENGTH = 1.9;
const FLAG = { width: 1.5, height: 1 };

/** A pole on a wall bracket at the origin, rising at 45 degrees towards -X. */
export function createFlagpole(): THREE.Group {
  const metal = new THREE.MeshLambertMaterial({ color: 0x70747a, flatShading: true });
  // Built upright, then tilted.
  const pole = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, POLE_LENGTH, 7), metal);
  shaft.position.y = POLE_LENGTH / 2;
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04), metal);
  ball.position.y = POLE_LENGTH;
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 7), metal);
  socket.position.y = 0.08;
  pole.add(shaft, ball, socket);
  pole.rotation.z = Math.PI / 4;

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.12), metal);
  const flag = createFlag();
  // The flag's top corner, a little below the tip.
  const corner = (POLE_LENGTH - 0.12) * Math.SQRT1_2;
  flag.position.set(-corner, corner - 0.03, 0);
  return new THREE.Group().add(pole, plate, flag);
}

function createFlag() {
  const cloth = texture(drawFlag());
  const material = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  const { position, shade } = drape();
  material.positionNode = position;
  // Darkened so the white only just shows against the night.
  material.colorNode = cloth.rgb.mul(0.4).mul(shade);

  const geometry = new THREE.PlaneGeometry(FLAG.width, FLAG.height, 48, 32);
  // Corner at the origin: X runs away from the pole, Y down along it.
  geometry.translate(-FLAG.width / 2, -FLAG.height / 2, 0);
  const flag = new THREE.Mesh(geometry, material);
  // The shader moves the cloth outside the bounds of the flat shape.
  flag.frustumCulled = false;
  return flag;
}

/**
 * Hangs the cloth from a pole at 45 degrees. The part under the pole stays flat;
 * whatever would stick out past the tip gathers into folds straight below it.
 */
function drape() {
  const out = positionGeometry.x.negate();
  const along = positionGeometry.y.negate();
  // Distance past the vertical line under the tip.
  const past = out.sub(along).mul(Math.SQRT1_2);
  const isGathered = past.greaterThan(0);

  // A meandering curve seen from above. It keeps the cloth's length, swinging
  // up to 2 radians each way (0.224, 0.577 and 0.353 are J0, J1 and J2 of 2).
  const rate = (2 * Math.PI) / 0.5;
  const turn = past.mul(rate);
  const foldX = past.mul(0.224).add(sin(turn.mul(2)).mul(0.353 / rate)).negate();
  const foldZ = turn.cos().oneMinus().mul((2 * 0.577) / rate);

  // A light, uneven breeze moves the cloth more the further it hangs down.
  const loose = out.div(FLAG.width).pow(1.5);
  const gust = sin(time.mul(0.6)).mul(0.6).add(sin(time.mul(1.37)).mul(0.4));
  const ripple = sin(out.mul(5).add(along.mul(2)).sub(time.mul(1.4))).mul(0.025);

  const position = vec3(
    select(isGathered, foldX, past.negate()).add(gust.mul(loose).mul(0.05)),
    out.add(along).mul(-Math.SQRT1_2),
    select(isGathered, foldZ, 0).add(gust.mul(0.06).add(ripple).mul(loose)),
  );
  // The scene's lights are too weak here to bring out the folds.
  const shade = select(isGathered, sin(turn).mul(0.35).add(0.85), 1);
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
    // Half of the middle petal, down to the band.
    'M0 -.5 C.03 -.39 .145 -.29 .145 -.15 C.145 -.04 .06 .04 .045 .19 L0 .19 Z ' +
      // Side petal, curling outwards and back in.
      'M.085 .19 C.09 .07 .15 -.105 .255 -.105 C.32 -.105 .367 -.05 .367 .02 ' +
      'C.367 .1 .32 .155 .262 .175 C.275 .12 .262 .075 .225 .075 C.18 .075 .16 .12 .16 .19 Z ' +
      // Band.
      'M0 .18 L.19 .18 L.19 .262 L0 .262 Z ' +
      // Flared foot.
      'M0 .25 L.05 .25 C.055 .3 .075 .335 .108 .36 C.09 .38 .07 .385 .052 .38 C.05 .42 .03 .46 0 .5 Z',
  );
  const whole = new Path2D(half);
  whole.addPath(half, new DOMMatrix([-1, 0, 0, 1, 0, 0]));
  return whole;
}

import * as THREE from 'three/webgpu';
import { LowPoly, type Point } from './low-poly';

/*
 * A low-poly BMW M4 (F82), in metres, nose towards +Z. Its proportions are measured
 * from the real shape, and each face follows one of its creases.
 */

const WHEEL_RADIUS = 0.34;
const WHEEL_X = 0.785;
const REAR_AXLE = -1.29;
const FRONT_AXLE = 1.525;
/** The points below come from a lowered car. This puts it back at its usual height. */
const RIDE_HEIGHT = 0.065;

const paint = flat(0x16181c, 0.3);
const carbon = flat(0x1b1d21, 0.45);
const trim = flat(0x0b0c0e, 0.5);
const glass = flat(0x141c27, 0.15);
const mesh = flat(0x050506, 0.9);
const gap = flat(0x050a14, 1);
const underside = new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.DoubleSide });
const rubber = flat(0x15161a, 0.9);
const alloy = flat(0x9da2ab, 0.4);
const wheelAlloy = flat(0x666b74, 0.4);
const darkAlloy = flat(0x44474e, 0.45);
const caliper = flat(0x2340b0, 0.3);
const lamp = flat(0xf6f1e4, 0.3);
const tailLight = flat(0xb3140f, 0.3);
const tailGlow = flat(0xff4a35, 0.3);
const plate = flat(0xe9edf2, 0.6);
const plateBlue = flat(0x1d4fa0, 0.6);

const POINTS = {
  // Bonnet: front edge, then two rows back to the windscreen.
  bonnet0: [0, 0.627, 2.214], bonnet1: [0.15, 0.629, 2.207], bonnetB: [0.31, 0.616, 2.189], bonnet2: [0.439, 0.596, 2.163],
  hoodA0: [0, 0.773, 1.859], hoodA1: [0.188, 0.773, 1.857], hoodA2: [0.36, 0.747, 1.861], hoodA3: [0.697, 0.705, 1.851],
  hoodB0: [0, 0.864, 1.45], hoodB1: [0.209, 0.863, 1.45], hoodB2: [0.331, 0.845, 1.453], hoodB3: [0.704, 0.799, 1.448],
  cowl0: [0, 0.889, 1.05], cowl1: [0.232, 0.889, 1.041], cowl2: [0.36, 0.873, 1.03], cowl3: [0.717, 0.838, 0.959],
  // Kidney grilles and headlights.
  nose0: [0, 0.571, 2.312], nose1: [0.021, 0.569, 2.315], nose2: [0.345, 0.558, 2.26],
  chin0: [0, 0.398, 2.329], chin1: [0.025, 0.401, 2.333], chin2: [0.303, 0.399, 2.286], chin3: [0.385, 0.463, 2.263],
  lightA: [0.414, 0.557, 2.22], lightB: [0.621, 0.596, 2.107], lightC: [0.843, 0.631, 1.802],
  lightD: [0.849, 0.538, 1.908], lightE: [0.744, 0.471, 2.08], lightF: [0.565, 0.449, 2.179], lightG: [0.426, 0.482, 2.234],
  // Front bumper: its crest, three intakes and bottom edge.
  crest0: [0, 0.36, 2.334], crest1: [0.395, 0.361, 2.278], crest2: [0.612, 0.377, 2.176], crest3: [0.792, 0.388, 2.079],
  mouth0: [0, 0.243, 2.337], mouth1: [0.341, 0.236, 2.291], mouth2: [0.381, 0.127, 2.252], mouth3: [0, 0.113, 2.295],
  ductA: [0.423, 0.198, 2.262], ductB: [0.499, 0.271, 2.236], ductC: [0.757, 0.308, 2.098],
  ductD: [0.759, 0.201, 2.075], ductE: [0.707, 0.116, 2.089], ductF: [0.499, 0.109, 2.206],
  lip0: [0, 0.082, 2.287], lip1: [0.383, 0.085, 2.24], lip2: [0.521, 0.072, 2.19], lip3: [0.776, 0.072, 2.044],
  // Front wheel arch: its edge, from back to front, and where the flare starts.
  archA0: [0.899, 0.07, 1.131], archA1: [0.924, 0.364, 1.152], archA2: [0.933, 0.566, 1.293], archA3: [0.93, 0.631, 1.431],
  archA4: [0.929, 0.631, 1.618], archA5: [0.925, 0.565, 1.756], archA6: [0.92, 0.364, 1.902], archA7: [0.895, 0.069, 1.919],
  flareA0: [0.876, 0.071, 1.073], flareA1: [0.895, 0.366, 1.084], flareA2: [0.904, 0.611, 1.252], flareA3: [0.895, 0.694, 1.414],
  flareA4: [0.894, 0.694, 1.637], flareA5: [0.893, 0.61, 1.809], flareA6: [0.894, 0.37, 1.967], flareA7: [0.87, 0.067, 1.987],
  // Side: sill, rocker, hollow, crease and shoulder, at the door's front, middle and back.
  sill1: [0.869, 0.069, 0.88], sill2: [0.867, 0.075, 0.25], sill3: [0.871, 0.08, -0.34],
  rocker0: [0.891, 0.18, 1.092], rocker1: [0.885, 0.191, 0.891], rocker2: [0.884, 0.2, 0.25], rocker3: [0.889, 0.212, -0.34],
  hollow1: [0.89, 0.42, 0.924], hollow2: [0.886, 0.44, 0.25], hollow3: [0.891, 0.46, -0.44],
  crease0: [0.9, 0.667, 1.16], crease1: [0.892, 0.7, 0.921], crease2: [0.887, 0.732, 0.25], crease3: [0.891, 0.767, -0.501],
  crease4: [0.895, 0.768, -0.95], crease5: [0.881, 0.788, -1.419],
  shoulder0: [0.796, 0.747, 1.449], shoulder1: [0.806, 0.771, 1.135], shoulder2: [0.804, 0.802, 0.849],
  shoulder3: [0.786, 0.841, 0.251], shoulder4: [0.792, 0.87, -0.451], shoulder5: [0.781, 0.883, -0.95],
  shoulder6: [0.766, 0.905, -1.351], shoulder7: [0.721, 0.877, -1.738],
  // Rear wheel arch, from front to back.
  archB0: [0.915, 0.09, -0.897], archB1: [0.942, 0.362, -0.919], archB2: [0.955, 0.566, -1.056], archB3: [0.954, 0.635, -1.196],
  archB4: [0.953, 0.633, -1.385], archB5: [0.953, 0.564, -1.524], archB6: [0.94, 0.361, -1.661], archB7: [0.907, 0.134, -1.68],
  flareB0: [0.879, 0.091, -0.839], flareB1: [0.898, 0.367, -0.849], flareB2: [0.915, 0.611, -1.019], flareB3: [0.912, 0.691, -1.179],
  flareB4: [0.908, 0.691, -1.4], flareB5: [0.905, 0.611, -1.57], flareB6: [0.894, 0.375, -1.722], flareB7: [0.873, 0.14, -1.727],
  rocker4: [0.897, 0.225, -0.857],
  // Windscreen, roof and rear window.
  screen0: [0, 0.886, 0.99], screen1: [0.36, 0.885, 0.96], screen2: [0.645, 0.865, 0.859], pillar: [0.711, 0.855, 0.81],
  roofA0: [0, 1.224, 0.279], roofA1: [0.299, 1.224, 0.27], roofA2: [0.555, 1.179, 0.278],
  roofB0: [0, 1.293, -0.249], roofB1: [0.3, 1.294, -0.25], roofB2: [0.538, 1.254, -0.247],
  roofC0: [0, 1.264, -0.82], roofC1: [0.301, 1.266, -0.819], roofC2: [0.555, 1.224, -0.818],
  roofD0: [0, 1.211, -1.08], roofD1: [0.301, 1.212, -1.081], roofD2: [0.575, 1.168, -1.08],
  back0: [0, 0.994, -1.801], back1: [0.331, 0.99, -1.781], back2: [0.547, 0.972, -1.709], hip: [0.634, 0.993, -1.661],
  // Side windows, clockwise from the mirror, and the pillar between them.
  windowA: [0.75, 0.884, 0.681], windowB: [0.631, 1.115, 0.323], windowC: [0.595, 1.195, -0.085], windowD: [0.604, 1.184, -0.469],
  windowE: [0.64, 1.109, -1], windowF: [0.702, 0.983, -1.329], windowG: [0.74, 0.924, -1.199],
  windowH: [0.76, 0.898, -0.42], windowI: [0.769, 0.862, 0.249], windowJ: [0.602, 1.205, -0.523], windowK: [0.775, 0.89, -0.481],
  // Boot lid with its raised lip, then the tail lights.
  lid0: [0, 0.949, -2.247], lid1: [0.293, 0.944, -2.243], lid2: [0.568, 0.92, -2.145],
  tail0: [0, 0.759, -2.203], tailA: [0.351, 0.772, -2.207], tailB: [0.564, 0.794, -2.137], tailC: [0.729, 0.843, -2.041],
  tailD: [0.795, 0.784, -1.871], tailE: [0.811, 0.672, -1.997], tailF: [0.694, 0.662, -2.132], tailG: [0.403, 0.654, -2.207],
  // Rear bumper: shelf, reflector pockets, then the diffuser.
  shelf0: [0, 0.552, -2.249], shelf1: [0.446, 0.552, -2.23],
  edge0: [0, 0.511, -2.331], edge1: [0.421, 0.514, -2.308], edge2: [0.684, 0.501, -2.193], edge3: [0.798, 0.504, -2.066],
  edge4: [0.874, 0.511, -1.882],
  pocketA: [0.481, 0.387, -2.294], pocketB: [0.717, 0.389, -2.189], pocketC: [0.723, 0.27, -2.161], pocketD: [0.504, 0.246, -2.255],
  under0: [0, 0.277, -2.326], under1: [0.423, 0.266, -2.302], under2: [0.487, 0.196, -2.222], under3: [0.544, 0.187, -2.191],
  under4: [0.783, 0.158, -2.044], under5: [0.841, 0.151, -1.899],
  diffuser0: [0, 0.15, -2.13], diffuser1: [0.43, 0.15, -2.13],
  reflectorA: [0.52, 0.362, -2.262], reflectorB: [0.69, 0.362, -2.19],
  glowA: [0.43, 0.688, -2.203], glowB: [0.69, 0.685, -2.112], glowC: [0.765, 0.7, -2.005],
  glowD: [0.42, 0.745, -2.198], glowE: [0.6, 0.762, -2.145],
  ramp0: [0, 0.971, -2.159], ramp1: [0.3, 0.956, -2.14], ramp2: [0.545, 0.922, -2.051],
  kick0: [0, 0.991, -2.287], kick1: [0.299, 0.976, -2.272], kick2: [0.571, 0.936, -2.159],
  // Fender vent.
  ventA: [0.903, 0.625, 1.135], ventB: [0.9, 0.642, 1.05], ventC: [0.897, 0.555, 0.99], ventD: [0.898, 0.445, 1.03],
  strakeA: [0.902, 0.548, 1.085], strakeB: [0.898, 0.56, 0.945],
} satisfies Record<string, Point>;

export function createM4(): THREE.Group {
  const body = new LowPoly(POINTS);
  addFront(body);
  addSides(body);
  addCabin(body);
  addRear(body);
  addUnderside(body);

  const shell = body.build();
  shell.position.y = RIDE_HEIGHT;
  const car = new THREE.Group().add(shell);
  for (const z of [REAR_AXLE, FRONT_AXLE]) {
    for (const side of [-1, 1]) {
      const wheel = createWheel(side);
      wheel.position.set(side * WHEEL_X, WHEEL_RADIUS, z);
      wheel.rotation.y = side < 0 ? Math.PI : 0;
      car.add(wheel);
    }
  }
  return car;
}

type Body = LowPoly<keyof typeof POINTS>;

function addFront(body: Body) {
  // Bonnet, with its raised middle.
  body.faces(paint, `
    bonnet0 bonnet1 hoodA1 hoodA0, bonnet1 bonnetB hoodA2 hoodA1, bonnetB bonnet2 hoodA2
    bonnet2 lightB hoodA3 hoodA2
    hoodA0 hoodA1 hoodB1 hoodB0, hoodA1 hoodA2 hoodB2 hoodB1, hoodA2 hoodA3 hoodB3 hoodB2
    hoodB0 hoodB1 cowl1 cowl0, hoodB1 hoodB2 cowl2 cowl1, hoodB2 hoodB3 cowl3 cowl2
  `);
  // Around the grilles and headlights.
  body.faces(paint, `
    nose0 nose1 bonnet1 bonnet0, nose1 nose2 bonnetB bonnet1, nose2 bonnet2 bonnetB
    nose2 lightA bonnet2, lightA lightB bonnet2, nose0 chin0 chin1 nose1
    nose2 chin3 lightG lightA
    chin0 crest0 crest1 chin2, chin2 crest1 chin3, chin3 crest1 lightG
    crest1 crest2 lightF lightG, crest2 crest3 lightE lightF, crest3 flareA6 lightD lightE
  `);
  // Bumper, around the intakes.
  body.faces(paint, `
    crest0 mouth0 mouth1 crest1, crest1 mouth1 ductA ductB, crest1 ductB crest2
    crest2 ductB ductC crest3, crest3 ductC ductD flareA6
    flareA6 ductD flareA7, ductD ductE lip3 flareA7
    mouth3 lip0 lip1 mouth2, mouth1 mouth2 ductA, mouth2 lip1 ductF ductA
    lip1 lip2 ductF, ductF lip2 lip3 ductE
  `);

  body.recess('nose1 nose2 chin3 chin2 chin1', {
    frame: 0.011, frameMaterial: alloy, depth: 0.05, wall: trim, floor: mesh,
  });
  for (let i = 0; i < 6; i++) {
    const x = 0.07 + i * 0.047;
    const slat = new THREE.BoxGeometry(0.012, i === 5 ? 0.09 : 0.135, 0.03);
    body.pair(darkAlloy, slat.translate(x, i === 5 ? 0.503 : 0.483, 2.293 - x * 0.14));
  }

  body.recess('lightA lightB lightC lightD lightE lightF lightG', {
    frame: 0.006, frameMaterial: trim, depth: 0.05, wall: mesh, floor: mesh,
  });
  for (const [x, y, z] of [[0.55, 0.514, 2.125], [0.695, 0.534, 2.036]]) {
    const facing = (shape: THREE.BufferGeometry, forward: number) =>
      shape.rotateX(Math.PI / 2).translate(0, 0, forward).rotateY(0.5).translate(x, y, z);
    body.pair(trim, facing(new THREE.CylinderGeometry(0.046, 0.05, 0.05, 6), 0));
    body.pair(lamp, facing(new THREE.CylinderGeometry(0.046, 0.046, 0.006, 6), 0.024));
    body.pair(trim, facing(new THREE.CylinderGeometry(0.036, 0.036, 0.006, 6), 0.026));
    body.pair(alloy, facing(new THREE.CylinderGeometry(0.018, 0.022, 0.008, 6), 0.031));
  }

  const intake = { frame: 0.01, frameMaterial: trim, depth: 0.07, floor: mesh };
  body.recessAcross('mouth0 mouth1 mouth2 mouth3', intake);
  body.recess('ductA ductB ductC ductD ductE ductF', intake);
  body.add(darkAlloy, new THREE.BoxGeometry(0.66, 0.012, 0.03).translate(0, 0.18, 2.255));

  // Splitter.
  const splitter: [number, number][] = [[0, 2.33], [0.4, 2.29], [0.55, 2.235], [0.8, 2.07], [0.86, 1.98], [0, 1.98]];
  body.pair(carbon, slab(splitter, 0.045, 0.075));
  addBadge(body, 0.75, [0, 0.603, 2.262]);
}

function addBadge(body: Body, tilt: number, position: Point) {
  const disc = (radius: number, height: number) =>
    new THREE.CylinderGeometry(radius, radius, height, 8).rotateX(tilt).translate(...position);
  body.add(trim, disc(0.042, 0.012));
  body.add(plate, disc(0.028, 0.018));
}

function addSides(body: Body) {
  body.faces(paint, `
    lightB lightC hoodA3, hoodA3 lightC shoulder0 hoodB3, hoodB3 shoulder0 shoulder1 cowl3
    cowl3 shoulder1 shoulder2 pillar
    flareA4 lightC shoulder0, flareA4 flareA5 lightC, flareA5 lightD lightC, flareA5 flareA6 lightD
    flareA3 flareA4 shoulder0, crease0 flareA3 shoulder0, crease0 shoulder0 shoulder1
    crease0 flareA2 flareA3, flareA1 flareA2 crease0
    crease0 shoulder1 shoulder2 crease1
  `);
  // Between the wheels, from the shoulder down.
  body.faces(paint, `
    crease1 shoulder2 shoulder3 crease2, crease2 shoulder3 shoulder4 crease3, crease3 shoulder4 shoulder5 crease4
    flareA1 crease0 crease1 hollow1, hollow1 crease1 crease2 hollow2, hollow2 crease2 crease3 hollow3
    hollow3 crease3 crease4 flareB1, flareB1 crease4 flareB2
    rocker0 flareA1 hollow1 rocker1, rocker1 hollow1 hollow2 rocker2, rocker2 hollow2 hollow3 rocker3
    rocker3 hollow3 flareB1 rocker4
  `);
  body.faces(carbon, `
    flareA0 rocker0 rocker1 sill1, sill1 rocker1 rocker2 sill2, sill2 rocker2 rocker3 sill3
    sill3 rocker3 rocker4 flareB0
  `);
  // Rear haunches.
  body.faces(paint, `
    flareB2 crease4 flareB3, flareB3 crease4 crease5 flareB4, flareB4 crease5 flareB5
    crease4 shoulder5 shoulder6 crease5, crease5 shoulder6 shoulder7 tailD
    flareB5 crease5 tailD edge4, flareB5 edge4 flareB6, tailD tailE edge4
  `);
  // Flared arches.
  body.faces(paint, `
    archA0 archA1 flareA1 rocker0 flareA0, archA1 archA2 flareA2 flareA1, archA2 archA3 flareA3 flareA2
    archA3 archA4 flareA4 flareA3, archA4 archA5 flareA5 flareA4, archA5 archA6 flareA6 flareA5
    archA6 archA7 flareA7 flareA6
    archB0 archB1 flareB1 rocker4 flareB0, archB1 archB2 flareB2 flareB1, archB2 archB3 flareB3 flareB2
    archB3 archB4 flareB4 flareB3, archB4 archB5 flareB5 flareB4, archB5 archB6 flareB6 flareB5
    archB6 archB7 flareB7 flareB6
  `);

  // Door gaps, handle and fender vent.
  body.bar(gap, 'rocker1 hollow1 crease1 shoulder2', 0.007);
  body.bar(gap, 'rocker3 hollow3 crease3 shoulder4', 0.007);
  body.bar(gap, 'rocker1 rocker2 rocker3', 0.007);
  body.pair(paint, new THREE.BoxGeometry(0.03, 0.028, 0.2).rotateX(0.05).translate(0.893, 0.785, -0.29));
  body.faces(mesh, 'ventA ventB ventC ventD');
  body.bar(alloy, 'strakeA strakeB', 0.014);

  // Mirrors, narrower at the front and the outer end.
  const housing = new THREE.BoxGeometry(1, 1, 1);
  const corners = housing.getAttribute('position');
  for (let i = 0; i < corners.count; i++) {
    const [outer, top, front] = [corners.getX(i) > 0, corners.getY(i) > 0, corners.getZ(i) > 0];
    corners.setXYZ(
      i,
      outer ? (front ? 0.965 : 1.01) : 0.835,
      top ? (outer ? 0.955 : 0.975) - (front ? 0.025 : 0) : outer ? 0.85 : 0.862,
      front ? (outer ? 0.585 : 0.63) : 0.5,
    );
  }
  body.pair(paint, housing);
  body.pair(glass, new THREE.BoxGeometry(0.15, 0.08, 0.01).translate(0.92, 0.91, 0.497));
  body.pair(trim, new THREE.BoxGeometry(0.17, 0.03, 0.07).rotateZ(0.15).translate(0.81, 0.852, 0.565));
}

function addCabin(body: Body) {
  body.faces(trim, 'cowl0 cowl1 screen1 screen0, cowl1 cowl2 screen1, cowl2 cowl3 screen2 screen1');
  body.faces(paint, `
    cowl3 pillar screen2, screen2 pillar roofA2
    pillar windowA windowB roofA2, roofA2 windowB windowC roofB2, roofB2 windowC windowD roofC2
    windowD windowJ roofC2, roofC2 windowJ windowE roofD2
    roofD2 windowE windowF hip, roofD2 hip back2
    hip windowF shoulder6 shoulder7, windowF windowG shoulder6, windowG shoulder5 shoulder6
    windowG windowK shoulder4 shoulder5, windowK windowH shoulder4, windowH windowI shoulder3 shoulder4
    windowI windowA shoulder2 shoulder3, windowA pillar shoulder2
  `);
  body.faces(carbon, `
    roofA0 roofA1 roofB1 roofB0, roofA1 roofA2 roofB2 roofB1
    roofB0 roofB1 roofC1 roofC0, roofB1 roofB2 roofC2 roofC1
    roofC0 roofC1 roofD1 roofD0, roofC1 roofC2 roofD2 roofD1
  `);
  body.faces(trim, 'windowD windowJ windowK windowH');
  const pane = { frame: 0.016, frameMaterial: trim, depth: 0.012, floor: glass };
  body.recessAcross('screen0 screen1 screen2 roofA2 roofA1 roofA0', pane);
  body.recessAcross('roofD0 roofD1 roofD2 back2 back1 back0', pane);
  body.recess('windowA windowB windowC windowD windowH windowI', pane);
  body.recess('windowJ windowE windowF windowG windowK', pane);

  // Aerial.
  const fin = new THREE.ConeGeometry(0.03, 0.07, 4).rotateY(Math.PI / 4).scale(0.8, 1, 2.4);
  body.add(carbon, fin.translate(0, 1.265, -0.95));
}

function addRear(body: Body) {
  body.faces(paint, `
    back0 back1 lid1 lid0, back1 back2 lid2 lid1, back2 hip shoulder7, back2 shoulder7 tailC lid2
    shoulder7 tailD tailC
    lid0 lid1 tailA tail0, lid1 lid2 tailB tailA, lid2 tailC tailB
    tail0 tailA tailG, tail0 tailG shelf1 shelf0
    shelf0 shelf1 edge1 edge0, tailG tailF edge2 shelf1, shelf1 edge2 edge1
    tailF tailE edge3 edge2, tailE edge4 edge3
    edge0 edge1 under1 under0, edge1 pocketA under1, edge1 edge2 pocketB pocketA, edge2 edge3 pocketB
    pocketA pocketD under1, under1 pocketD under3 under2, pocketD pocketC under4 under3
    pocketB edge3 under4 pocketC, edge3 edge4 under5 under4, edge4 flareB6 flareB7 under5
  `);
  body.faces(trim, 'under0 under1 diffuser1 diffuser0, under1 under2 diffuser1, under2 under3 diffuser1');

  body.recess('tailA tailB tailC tailD tailE tailF tailG', {
    frame: 0.007, frameMaterial: trim, depth: 0.012, floor: tailLight,
  });
  body.recess('pocketA pocketB pocketC pocketD', {
    frame: 0.008, frameMaterial: paint, depth: 0.03, wall: trim, floor: mesh,
  });
  body.bar(tailLight, 'reflectorA reflectorB', 0.022);
  // The L-shaped light bars.
  body.bar(tailGlow, 'glowA glowB glowC', 0.018);
  body.bar(tailGlow, 'glowD glowE', 0.014);

  // Raised lip on the boot, fins and exhausts.
  body.faces(carbon, `
    ramp0 ramp1 kick1 kick0, ramp1 ramp2 kick2 kick1
    kick0 kick1 lid1 lid0, kick1 kick2 lid2 lid1, ramp2 kick2 lid2
  `);
  for (const x of [0.08, 0.19]) {
    body.pair(carbon, new THREE.BoxGeometry(0.014, 0.08, 0.12).translate(x, 0.18, -2.215));
  }
  for (const x of [0.272, 0.37]) {
    const pipe = (radius: number, length: number, z: number) =>
      new THREE.CylinderGeometry(radius, radius, length, 8).rotateX(Math.PI / 2).translate(x, 0.2, z);
    body.pair(alloy, pipe(0.041, 0.2, -2.19));
    body.pair(mesh, pipe(0.032, 0.01, -2.288));
  }

  addBadge(body, -1.9, [0, 0.855, -2.232]);

  // Plate, only at the back, as in Québec.
  const onPlate = (width: number, height: number, y: number, depth: number) =>
    new THREE.BoxGeometry(width, height, 0.01).translate(0, y, -2.236 - depth);
  body.add(trim, onPlate(0.35, 0.185, 0.668, 0));
  body.add(plate, onPlate(0.31, 0.15, 0.668, 0.006));
  body.add(plateBlue, onPlate(0.23, 0.05, 0.658, 0.009));
  body.add(plateBlue, onPlate(0.1, 0.014, 0.718, 0.009));
}

/** The floor and wheel wells, only there to keep daylight out. */
function addUnderside(body: Body) {
  const inner = 0.5;
  for (const arch of ['archA', 'archB'] as const) {
    const edge = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => POINTS[`${arch}${i}` as keyof typeof POINTS]);
    const [first, last] = [edge[0][2], edge[7][2]];
    const well = new THREE.PlaneGeometry(1, 1, edge.length - 1, 1);
    const vertices = well.getAttribute('position');
    edge.forEach(([x, y, z], i) => {
      vertices.setXYZ(i, x - 0.004, y, z);
      vertices.setXYZ(i + edge.length, inner, y, z);
    });
    body.pair(underside, well);
    const wall = new THREE.PlaneGeometry(Math.abs(last - first), 0.58).rotateY(Math.PI / 2);
    body.pair(underside, wall.translate(inner, 0.36, (first + last) / 2));
  }
  const floor = (width: number, from: number, to: number, y: number) =>
    new THREE.PlaneGeometry(width * 2, to - from).rotateX(-Math.PI / 2).translate(0, y, (from + to) / 2);
  body.add(underside, floor(inner, -2.13, 2.1, 0.1));
  body.add(underside, floor(0.86, -0.87, 1.1, 0.085));
  body.add(underside, floor(0.84, -2.0, -1.69, 0.16));
  body.add(underside, floor(0.84, 1.93, 2.03, 0.075));
}

/** A wheel with five twin spokes, facing +X. The left ones (`side` -1) get turned around. */
function createWheel(side: number) {
  const wheel = new LowPoly({});
  const sides = 14;
  const lathe = (material: THREE.Material, profile: [radius: number, x: number][]) => {
    const points = profile.map(([radius, x]) => new THREE.Vector2(radius, x));
    wheel.add(material, new THREE.LatheGeometry(points, sides).rotateZ(-Math.PI / 2));
  };
  const rim = 0.25;
  lathe(rubber, [
    [rim, -0.12], [0.315, -0.125], [WHEEL_RADIUS, -0.09], [WHEEL_RADIUS, 0.09], [0.315, 0.125], [rim, 0.12],
  ]);
  lathe(wheelAlloy, [[rim, 0.12], [rim - 0.008, 0.13], [rim - 0.026, 0.112]]);
  lathe(trim, [[rim - 0.026, 0.112], [rim - 0.035, 0.01], [0, 0.01]]);
  lathe(darkAlloy, [[0.175, 0.01], [0.175, 0.03], [0, 0.03]]);
  wheel.add(caliper, new THREE.BoxGeometry(0.05, 0.15, 0.065).translate(0.035, 0.03, side * -0.165));

  for (let i = 0; i < 5; i++) {
    for (const twin of [-1, 1]) {
      const spoke = new THREE.BoxGeometry(1, 1, 1);
      const corners = spoke.getAttribute('position');
      for (let k = 0; k < corners.count; k++) {
        const outer = corners.getY(k) > 0;
        // Dished: the hub sits deeper than the rim.
        const face = outer ? 0.12 : 0.095;
        corners.setXYZ(
          k,
          corners.getX(k) > 0 ? face : face - 0.04,
          outer ? rim - 0.018 : 0.03,
          twin * (outer ? 0.05 : 0.02) + corners.getZ(k) * (outer ? 0.03 : 0.026),
        );
      }
      wheel.add(wheelAlloy, spoke.rotateX((i / 5) * Math.PI * 2));
    }
  }
  lathe(wheelAlloy, [[0.052, 0.07], [0.048, 0.104], [0.03, 0.108]]);
  lathe(trim, [[0.03, 0.108], [0, 0.108]]);
  return wheel.build();
}

/** A flat plate between two heights, with its outline seen from above: [x, z] points. */
function slab(outline: [number, number][], bottom: number, top: number) {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)));
  return new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false })
    .rotateX(Math.PI / 2)
    .translate(0, top, 0);
}

function flat(color: number, roughness: number) {
  return new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });
}

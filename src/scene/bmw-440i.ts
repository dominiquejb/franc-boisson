import * as THREE from 'three/webgpu';
import { ARC8_RADIUS, createArc8 } from './arc8';
import { createCarbonFibre } from './carbon-fibre';
import { LowPoly, type Point } from './low-poly';

/*
 * A low-poly BMW 440i (F32), in metres, nose towards +Z. Its proportions are measured
 * from the real shape, and each face follows one of its creases.
 */

/**
 * Each axle, and how far out its wheels sit. It's a tuned car, so they poke about 1.5 cm out
 * of the arches, which are wider at the back.
 */
const AXLES = [
  { z: -1.29, wheelX: 0.845 },
  { z: 1.525, wheelX: 0.822 },
];
/** The points below come from a lowered car. This puts it back at its usual height. */
const RIDE_HEIGHT = 0.065;

const paint = flat(0x16181c, 0.3);
const carbon = flat(0x1b1d21, 0.45);
const spoilerCarbon = createCarbonFibre(0.009);
const mirrorCarbon = createCarbonFibre(0.0055);
const trim = flat(0x0b0c0e, 0.5);
const gloss = flat(0x0b0c0e, 0.2);
const indicator = flat(0xd5dae0, 0.25);
const glass = flat(0x141c27, 0.15);
const mesh = flat(0x050506, 0.9);
const gap = flat(0x050a14, 1);
const underside = new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.DoubleSide });
const alloy = flat(0x9da2ab, 0.4);
const darkAlloy = flat(0x44474e, 0.45);
const steel = flat(0x6d7077, 0.45);
const caliper = flat(0x2340b0, 0.3);
const lamp = flat(0xf6f1e4, 0.3);
const badgeBlue = flat(0x1f5fae, 0.4);
const badgeWhite = flat(0xf4f4f2, 0.4);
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
  // Boot lid, then the tail lights.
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
  // Boot spoiler, from the middle outwards: front edge, crease, lip, underside of the lip, and
  // where it meets the boot. The lip is cut lower between the first two columns.
  spoilerA0: [0, 0.971, -2.06], spoilerA1: [0.285, 0.968, -2.05], spoilerA2: [0.335, 0.963, -2.043], spoilerA3: [0.47, 0.95, -2.015], spoilerA4: [0.56, 0.942, -1.985],
  spoilerB0: [0, 0.98, -2.17], spoilerB1: [0.285, 0.977, -2.16], spoilerB2: [0.335, 0.981, -2.158], spoilerB3: [0.47, 0.968, -2.12], spoilerB4: [0.572, 0.946, -2.07],
  spoilerC0: [0, 1.02, -2.272], spoilerC1: [0.285, 1.012, -2.262], spoilerC2: [0.335, 1.03, -2.285], spoilerC3: [0.47, 1.008, -2.235], spoilerC4: [0.585, 0.955, -2.145],
  spoilerD0: [0, 1.008, -2.268], spoilerD1: [0.285, 1, -2.258], spoilerD2: [0.335, 1.018, -2.281], spoilerD3: [0.47, 0.996, -2.231], spoilerD4: [0.585, 0.943, -2.141],
  spoilerE0: [0, 0.949, -2.247], spoilerE1: [0.285, 0.945, -2.243], spoilerE2: [0.335, 0.941, -2.229], spoilerE3: [0.47, 0.93, -2.181], spoilerE4: [0.575, 0.917, -2.141],
  spoilerTip: [0.628, 0.902, -2.06],
  // Mirror cap: the horn's tip, the scoop beneath it, the brow along the front, and the rear rim.
  horn: [0.738, 0.977, 0.522], scoop1: [0.775, 0.95, 0.545], scoop2: [0.793, 0.92, 0.57],
  brow1: [0.8, 0.962, 0.568], brow2: [0.845, 0.94, 0.595], brow3: [0.895, 0.945, 0.587], brow4: [0.96, 0.925, 0.545],
  brow5: [0.99, 0.905, 0.505],
  rim1: [0.815, 0.976, 0.505], rim2: [0.895, 0.968, 0.488], rim3: [0.965, 0.947, 0.473], rim4: [0.997, 0.915, 0.466],
  // The indicator's top edge, the base's top and bottom edges, then the inner and lower back edges.
  strip2: [0.89, 0.876, 0.613], strip3: [0.965, 0.883, 0.557], strip4: [0.998, 0.887, 0.511], strip5: [1.008, 0.889, 0.464],
  base0: [0.797, 0.858, 0.585], base1: [0.872, 0.859, 0.622], base2: [0.89, 0.86, 0.614], base3: [0.966, 0.866, 0.558],
  base4: [1, 0.87, 0.512], base5: [1.01, 0.872, 0.463],
  foot0: [0.8, 0.835, 0.575], foot1: [0.872, 0.835, 0.595], foot3: [0.955, 0.842, 0.54], foot4: [0.985, 0.848, 0.505],
  foot5: [0.995, 0.85, 0.466],
  inner1: [0.785, 0.95, 0.512], inner2: [0.797, 0.915, 0.509], inner3: [0.8, 0.858, 0.508],
  heel0: [0.808, 0.838, 0.507], heel1: [0.862, 0.831, 0.495],
  // Fender vent.
  ventA: [0.903, 0.625, 1.135], ventB: [0.9, 0.642, 1.05], ventC: [0.897, 0.555, 0.99], ventD: [0.898, 0.445, 1.03],
  strakeA: [0.902, 0.548, 1.085], strakeB: [0.898, 0.56, 0.945],
} satisfies Record<string, Point>;

export function createBmw440i(): THREE.Group {
  const body = new LowPoly(POINTS);
  addFront(body);
  addSides(body);
  addMirrors(body);
  addCabin(body);
  addRear(body);
  addUnderside(body);

  const shell = body.build();
  shell.position.y = RIDE_HEIGHT;
  const car = new THREE.Group().add(shell);
  const wheel = createArc8();
  for (const { z, wheelX } of AXLES) {
    for (const side of [-1, 1]) {
      const corner = wheel.clone();
      corner.position.set(side * wheelX, ARC8_RADIUS, z);
      corner.rotation.y = side < 0 ? Math.PI : 0;
      car.add(corner);
    }
    const pair = createBrakes(wheelX);
    pair.position.set(0, ARC8_RADIUS, z);
    car.add(pair);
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

/** An eight-sided disc in blue and white quarters, blue at the top left. */
function addBadge(body: Body, tilt: number, position: Point) {
  const quarter = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const wedge = new THREE.CylinderGeometry(0.042, 0.042, 0.016, 2, 1, false, i * quarter, quarter);
    body.add(i % 2 === 0 ? badgeBlue : badgeWhite, wedge.rotateX(tilt).translate(...position));
  }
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
}

/** M-style mirrors: a carbon cap with a horn reaching in towards the window, on a black base. */
function addMirrors(body: Body) {
  const middle: Point = [0.89, 0.9, 0.53];
  body.faces(mirrorCarbon, `
    horn scoop1 brow1, scoop1 scoop2 brow2 brow1, scoop2 base0 base1 brow2
    horn brow1 rim1, brow1 brow2 rim1, brow2 rim2 rim1, brow2 brow3 rim2
    brow3 brow4 rim3 rim2, brow4 brow5 rim4 rim3
    brow2 base1 base2 brow3, base2 strip2 brow3, brow3 strip2 strip3 brow4, brow4 strip3 strip4 brow5
    brow5 strip4 strip5 rim4
  `, middle);
  // The indicator, let into the lower edge of the cap.
  body.faces(indicator, `
    strip2 strip3 base3 base2, strip3 strip4 base4 base3, strip4 strip5 base5 base4
  `, middle);
  body.faces(gloss, `
    base0 base1 foot1 foot0, base1 base2 base3 foot3 foot1, base3 base4 foot4 foot3, base4 base5 foot5 foot4
    foot0 foot1 heel1 heel0, foot1 foot3 heel1, foot3 foot4 foot5 heel1
    scoop2 base0 inner3 inner2, base0 foot0 heel0 inner3
    horn rim1 inner1, rim1 rim2 rim3 rim4 strip5 base5 foot5 heel1 heel0 inner3 inner2 inner1
  `, middle);
  // Under the horn, which curls around the gap beside the window.
  body.faces(gloss, 'horn scoop1 inner1, scoop1 scoop2 inner2 inner1', [0.79, 0.975, 0.525]);

  const onBack = ([x, y]: number[]): Point => [x, y, 0.517 - 0.218 * (x - 0.738)];
  const outline = [
    [0.818, 0.95], [0.836, 0.961], [0.895, 0.955], [0.955, 0.938], [0.984, 0.91], [0.992, 0.87], [0.968, 0.854],
    [0.862, 0.843], [0.836, 0.856],
  ].map(onBack);
  const pane = new THREE.BufferGeometry();
  const fan = outline.slice(2).flatMap((point, i) => [outline[0], outline[i + 1], point]);
  pane.setAttribute('position', new THREE.Float32BufferAttribute(fan.flat(), 3));
  body.pair(glass, pane);
  // The arm.
  body.pair(gloss, new THREE.BoxGeometry(0.17, 0.034, 0.08).rotateZ(0.2).translate(0.795, 0.835, 0.57));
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

  addSpoiler(body);

  // Fins and exhausts.
  for (const x of [0.08, 0.19]) {
    body.pair(carbon, new THREE.BoxGeometry(0.014, 0.08, 0.12).translate(x, 0.18, -2.215));
  }
  // One on each side.
  const pipe = (radius: number, length: number, z: number) =>
    new THREE.CylinderGeometry(radius, radius, length, 8).rotateX(Math.PI / 2).translate(0.321, 0.2, z);
  body.pair(alloy, pipe(0.041, 0.2, -2.19));
  body.pair(mesh, pipe(0.032, 0.01, -2.288));

  addBadge(body, -1.9, [0, 0.855, -2.232]);

  // Plate, only at the back, as in Québec.
  const onPlate = (width: number, height: number, y: number, depth: number) =>
    new THREE.BoxGeometry(width, height, 0.01).translate(0, y, -2.236 - depth);
  body.add(trim, onPlate(0.35, 0.185, 0.668, 0));
  body.add(plate, onPlate(0.31, 0.15, 0.668, 0.006));
  body.add(plateBlue, onPlate(0.23, 0.05, 0.658, 0.009));
  body.add(plateBlue, onPlate(0.1, 0.014, 0.718, 0.009));
}

/** A high-kick duckbill: it ramps up off the boot, with a notch either side of the middle. */
function addSpoiler(body: Body) {
  const rows = ['A', 'B', 'C', 'D', 'E'];
  const faces: string[] = [];
  for (let row = 0; row + 1 < rows.length; row++) {
    const [front, back] = [`spoiler${rows[row]}`, `spoiler${rows[row + 1]}`];
    for (let i = 0; i < 4; i++) {
      faces.push(`${front}${i} ${front}${i + 1} ${back}${i + 1}`, `${front}${i} ${back}${i + 1} ${back}${i}`);
    }
    faces.push(`${front}4 spoilerTip ${back}4`);
  }
  body.faces(spoilerCarbon, faces.join(','));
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

/** The discs and calipers of one axle, seen through the wheels. */
function createBrakes(wheelX: number) {
  const brakes = new LowPoly({});
  const disc = new THREE.CylinderGeometry(0.18, 0.18, 0.02, 16).rotateZ(Math.PI / 2);
  brakes.pair(steel, disc.translate(wheelX + 0.015, 0, 0));
  const hat = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 12).rotateZ(Math.PI / 2);
  brakes.pair(darkAlloy, hat.translate(wheelX + 0.02, 0, 0));
  const block = new THREE.BoxGeometry(0.05, 0.15, 0.065).translate(wheelX + 0.03, 0.03, -0.165);
  brakes.pair(caliper, block);
  return brakes.build();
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

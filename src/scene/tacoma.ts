import * as THREE from 'three/webgpu';
import { addFloor, addMirrors, addOvalsBadge, addWheels, addWheelWell, createWheel, flat } from './car-parts';
import { LowPoly, type Point } from './low-poly';

/*
 * A low-poly Toyota Tacoma Xtracab 4x4 (first generation, around 1998), in metres, nose
 * towards +Z. Its bed has a cover, so that logs can land on it without falling through.
 */

const WHEEL_RADIUS = 0.385;
const WHEEL_X = 0.765;
const FRONT_AXLE = 1.7;
const REAR_AXLE = -1.4;

const paint = flat(0x92979d, 0.35);
const flare = flat(0x1a1b1e, 0.8);
const trim = flat(0x101114, 0.6);
const gap = flat(0x15161a, 1);
const cover = flat(0x17181b, 0.95);
const glass = flat(0x141c27, 0.15);
const mesh = flat(0x050506, 0.9);
const lamp = flat(0xe9e6da, 0.2);
const amber = flat(0xe07a1c, 0.3);
const tailLight = flat(0x9c100d, 0.3);
const chrome = flat(0xc3c7cd, 0.2);
const silver = flat(0xa6aab2, 0.35);
const plate = flat(0xe9edf2, 0.6);
const plateBlue = flat(0x1d4fa0, 0.6);

const POINTS = {
  // Bonnet: front edge, a middle row, then the back edge.
  bonnet0: [0, 1.03, 2.43], bonnet1: [0.4, 1.028, 2.405], bonnet2: [0.68, 1.012, 2.33], bonnet3: [0.795, 0.992, 2.17],
  hood0: [0, 1.135, 1.8], hood1: [0.42, 1.13, 1.78], hood2: [0.7, 1.1, 1.72],
  cowl0: [0, 1.215, 1.23], cowl1: [0.42, 1.208, 1.2], cowl2: [0.7, 1.19, 1.08],
  // Grille, then the headlight with its indicator round the corner.
  grille0: [0, 1.008, 2.445], grille1: [0.39, 1.002, 2.42], grille2: [0.36, 0.835, 2.46], grille3: [0, 0.835, 2.485],
  lightA: [0.425, 1, 2.412], lightB: [0.68, 0.985, 2.342], lightC: [0.812, 0.965, 2.165],
  lightD: [0.838, 0.845, 2.2], lightE: [0.7, 0.835, 2.38], lightF: [0.4, 0.835, 2.455],
  // Bumper: back of its top, top edge, bottom of the chrome, then the bottom edge.
  sill0: [0, 0.8, 2.48], sillA: [0.38, 0.8, 2.455], sillB: [0.7, 0.8, 2.375], sillC: [0.845, 0.8, 2.2],
  bumper0: [0, 0.79, 2.58], bumper1: [0.45, 0.79, 2.555], bumper2: [0.78, 0.79, 2.44], bumper3: [0.875, 0.79, 2.235],
  chrome0: [0, 0.7, 2.585], chrome1: [0.45, 0.7, 2.56], chrome2: [0.785, 0.7, 2.445], chrome3: [0.878, 0.7, 2.225],
  mouthA: [0, 0.67, 2.58], mouthB: [0.42, 0.67, 2.558], mouthC: [0.4, 0.595, 2.54], mouthD: [0, 0.595, 2.56],
  low0: [0, 0.53, 2.535], low1: [0.45, 0.53, 2.51], low2: [0.76, 0.54, 2.405], low3: [0.86, 0.56, 2.235],
  // Front wheel arch: the edge of its flare from back to front, then where the flare starts.
  archA0: [0.89, 0.48, 1.24], archA1: [0.897, 0.6, 1.27], archA2: [0.9, 0.74, 1.38], archA3: [0.9, 0.83, 1.57],
  archA4: [0.9, 0.83, 1.83], archA5: [0.9, 0.74, 2.02], archA6: [0.897, 0.6, 2.13], archA7: [0.89, 0.48, 2.16],
  flareA0: [0.835, 0.48, 1.155], flareA1: [0.848, 0.63, 1.19], flareA2: [0.85, 0.81, 1.315], flareA3: [0.842, 0.915, 1.54],
  flareA4: [0.838, 0.915, 1.86], flareA5: [0.842, 0.81, 2.085], flareA6: [0.846, 0.63, 2.205], flareA7: [0.84, 0.48, 2.225],
  // Side: sill, lower door, crease and shoulder, at the door's front and back and the cab's back.
  wing1: [0.808, 1.062, 1.7], wing2: [0.812, 1.142, 1.06],
  sill1: [0.822, 0.48, 1.05], sill2: [0.824, 0.48, -0.02], sill3: [0.824, 0.48, -0.57],
  lower1: [0.845, 0.68, 1.05], lower2: [0.847, 0.68, -0.02], lower3: [0.847, 0.68, -0.57],
  crease1: [0.848, 0.98, 1.05], crease2: [0.85, 0.985, -0.02], crease3: [0.85, 0.985, -0.57],
  shoulder1: [0.795, 1.198, 0.97], shoulder2: [0.8, 1.208, -0.02], shoulder3: [0.798, 1.212, -0.57],
  // Windscreen, roof and back window.
  screen0: [0, 1.225, 1.17], screen1: [0.42, 1.218, 1.14], screen2: [0.68, 1.202, 1.02],
  roofA0: [0, 1.665, 0.54], roofA1: [0.4, 1.66, 0.52], roofA2: [0.595, 1.622, 0.46],
  roofB0: [0, 1.722, 0.03], roofB1: [0.42, 1.716, 0.03], roofB2: [0.625, 1.672, 0.02],
  roofC0: [0, 1.695, -0.43], roofC1: [0.42, 1.69, -0.43], roofC2: [0.622, 1.645, -0.4],
  deck0: [0, 1.225, -0.59], deck1: [0.7, 1.222, -0.58],
  paneA: [0, 1.61, -0.458], paneB: [0.54, 1.598, -0.452], paneC: [0.6, 1.29, -0.558], paneD: [0, 1.29, -0.567],
  // Door window, then the small one behind it.
  windowA: [0.765, 1.222, 0.84], windowB: [0.638, 1.585, 0.38], windowC: [0.65, 1.632, 0.05], windowD: [0.775, 1.232, 0.05],
  windowE: [0.775, 1.234, -0.07], windowF: [0.651, 1.63, -0.07], windowG: [0.655, 1.602, -0.36], windowH: [0.768, 1.24, -0.44],
  // Bed: its rail, crease and sill, at both ends.
  rail1: [0.812, 1.205, -0.62], rail2: [0.812, 1.205, -2.42], bed1: [0.85, 0.985, -0.62], bed2: [0.85, 0.985, -2.42],
  side1: [0.847, 0.68, -0.62], side2: [0.847, 0.7, -2.42], base1: [0.824, 0.48, -0.62], base2: [0.835, 0.6, -2.42],
  front0: [0, 1.205, -0.62],
  // Rear wheel arch, from front to back.
  archB0: [0.89, 0.48, -0.94], archB1: [0.897, 0.6, -0.97], archB2: [0.9, 0.74, -1.08], archB3: [0.9, 0.83, -1.27],
  archB4: [0.9, 0.83, -1.53], archB5: [0.9, 0.74, -1.72], archB6: [0.897, 0.6, -1.83], archB7: [0.89, 0.5, -1.86],
  flareB0: [0.835, 0.48, -0.855], flareB1: [0.848, 0.63, -0.89], flareB2: [0.85, 0.81, -1.015], flareB3: [0.85, 0.915, -1.24],
  flareB4: [0.85, 0.915, -1.56], flareB5: [0.85, 0.81, -1.785], flareB6: [0.848, 0.63, -1.905], flareB7: [0.835, 0.5, -1.94],
  // Tailgate and tail lights.
  gate0: [0, 1.205, -2.46], gate1: [0.665, 1.205, -2.45], gate2: [0.665, 0.66, -2.46], gate3: [0, 0.66, -2.47],
  tailA: [0.68, 1.09, -2.448], tailB: [0.84, 1.085, -2.42], tailC: [0.855, 0.76, -2.42], tailD: [0.68, 0.75, -2.458],
  tailE: [0.841, 1.075, -2.34], tailF: [0.855, 0.765, -2.34], tailG: [0.857, 0.985, -2.42], tailH: [0.857, 0.985, -2.34],
  // Door gaps, and the one between the cab and the bed.
  split1: [0.8, 1.2, -0.595], split2: [0.848, 0.985, -0.595], split3: [0.845, 0.68, -0.595], split4: [0.822, 0.48, -0.595],
} satisfies Record<string, Point>;

type Body = LowPoly<keyof typeof POINTS>;

export function createTacoma(): THREE.Group {
  const body: Body = new LowPoly(POINTS);
  addFront(body);
  addSides(body);
  addCab(body);
  addBed(body);
  addMirrors(body, trim, [0.94, 1.3, 0.8], [0.21, 0.19, 0.12]);
  addChassis(body);

  const car = new THREE.Group().add(body.build());
  const wheel = createWheel({
    radius: WHEEL_RADIUS, width: 0.26, rim: 0.215, spokes: 5, spokeWidth: 0.085, swirl: 0, metal: silver,
  });
  addWheels(car, wheel, WHEEL_RADIUS, WHEEL_X, [REAR_AXLE, FRONT_AXLE]);
  return car;
}

function addFront(body: Body) {
  body.faces(paint, `
    bonnet0 bonnet1 hood1 hood0, bonnet1 bonnet2 hood2 hood1, bonnet2 bonnet3 hood2, bonnet3 wing1 hood2
    hood0 hood1 cowl1 cowl0, hood1 hood2 cowl2 cowl1, hood2 wing1 wing2 cowl2
    bonnet0 bonnet1 grille1 grille0, bonnet1 lightA grille1, bonnet1 bonnet2 lightB lightA, bonnet2 bonnet3 lightC lightB
    grille1 lightA lightF grille2
    grille3 grille2 sillA sill0, grille2 lightF sillA, lightF lightE sillB sillA, lightE lightD sillC sillB
  `);
  body.recessAcross('grille0 grille1 grille2 grille3', {
    frame: 0.026, frameMaterial: chrome, depth: 0.04, wall: trim, floor: mesh,
  });
  for (const y of [0.88, 0.92, 0.96]) {
    body.add(trim, new THREE.BoxGeometry(0.7, 0.012, 0.03).translate(0, y, 2.425));
  }
  addOvalsBadge(body, chrome, 0.12, { at: [0, 0.922, 2.438], lean: 0.1 });
  const lens = { frame: 0.01, frameMaterial: trim, depth: 0.018 };
  body.recess('lightA lightB lightE lightF', { ...lens, floor: lamp });
  body.recess('lightB lightC lightD lightE', { ...lens, floor: amber });

  body.faces(chrome, `
    sill0 sillA bumper1 bumper0, sillA sillB bumper2 bumper1, sillB sillC bumper3 bumper2
    bumper0 bumper1 chrome1 chrome0, bumper1 bumper2 chrome2 chrome1, bumper2 bumper3 chrome3 chrome2
  `);
  body.faces(flare, `
    chrome0 chrome1 mouthB mouthA, chrome1 low1 mouthC mouthB, mouthD mouthC low1 low0
    chrome1 chrome2 low2 low1, chrome2 chrome3 low3 low2
  `);
  body.recessAcross('mouthA mouthB mouthC mouthD', { frame: 0.006, frameMaterial: trim, depth: 0.04, floor: mesh });
  body.pair(amber, new THREE.BoxGeometry(0.13, 0.06, 0.02).rotateY(0.335).translate(0.62, 0.635, 2.485));
}

function addSides(body: Body) {
  body.faces(paint, `
    bonnet3 lightC flareA4 wing1, lightC lightD flareA5 flareA4, lightD sillC flareA6 flareA5
    wing1 flareA4 flareA3, wing1 flareA3 crease1 wing2, flareA3 flareA2 crease1
    flareA2 flareA1 lower1 crease1, flareA1 flareA0 sill1 lower1
    wing2 crease1 shoulder1, cowl2 wing2 shoulder1
    crease1 shoulder1 shoulder2 crease2, crease2 shoulder2 shoulder3 crease3
    lower1 crease1 crease2 lower2, lower2 crease2 crease3 lower3
    sill1 lower1 lower2 sill2, sill2 lower2 lower3 sill3
    rail1 rail2 bed2 bed1, bed1 bed2 flareB4 flareB3, bed1 flareB3 flareB2
    bed1 flareB2 flareB1 side1, side1 flareB1 flareB0 base1
    bed2 flareB5 flareB4, bed2 side2 flareB6 flareB5, side2 base2 flareB7 flareB6
  `);
  body.faces(trim, 'sillC bumper3 chrome3 flareA6, flareA6 chrome3 low3 flareA7');
  for (const end of ['A', 'B']) {
    const faces = [0, 1, 2, 3, 4, 5, 6].map((i) =>
      `arch${end}${i} arch${end}${i + 1} flare${end}${i + 1} flare${end}${i}`);
    body.faces(flare, faces.join(','));
  }
  body.bar(gap, 'sill1 lower1 crease1 shoulder1', 0.008);
  body.bar(gap, 'sill2 lower2 crease2 shoulder2', 0.008);
  body.bar(gap, 'split1 split2 split3 split4', 0.024);
  body.pair(trim, new THREE.BoxGeometry(0.03, 0.04, 0.13).translate(0.834, 1.08, 0.1));
}

function addCab(body: Body) {
  body.faces(trim, 'cowl0 cowl1 screen1 screen0, cowl1 cowl2 screen2 screen1');
  body.faces(paint, `
    cowl2 shoulder1 screen2, screen2 shoulder1 windowA, screen2 windowA windowB roofA2
    roofA2 windowB windowC roofB2, roofB2 windowC windowF, roofB2 windowF windowG roofC2
    roofC2 windowG windowH shoulder3, roofC2 shoulder3 deck1
    shoulder1 shoulder2 windowD windowA, shoulder2 windowE windowD, shoulder2 shoulder3 windowH windowE
    windowD windowC windowF windowE
    roofA0 roofA1 roofB1 roofB0, roofA1 roofA2 roofB2 roofB1
    roofB0 roofB1 roofC1 roofC0, roofB1 roofB2 roofC2 roofC1
  `);
  // The back of the cab, which faces the bed.
  body.faces(paint, `
    roofC0 roofC1 paneB paneA, roofC1 roofC2 paneB, roofC2 deck1 paneC paneB, deck0 deck1 paneC paneD
  `, [0, 1.4, 0]);
  const pane = { frame: 0.018, frameMaterial: trim, depth: 0.012, floor: glass };
  body.recessAcross('screen0 screen1 screen2 roofA2 roofA1 roofA0', pane);
  body.recessAcross('paneA paneB paneC paneD', pane);
  body.recess('windowA windowB windowC windowD', pane);
  body.recess('windowE windowF windowG windowH', pane);
  // The third brake light.
  body.add(tailLight, new THREE.BoxGeometry(0.2, 0.03, 0.03).translate(0, 1.655, -0.452));
}

function addBed(body: Body) {
  body.faces(paint, `
    gate0 gate1 gate2 gate3, gate1 rail2 tailB tailA, gate1 tailA tailD gate2, gate2 tailD tailC base2
  `);
  body.recess('tailA tailB tailC tailD', { frame: 0.008, frameMaterial: trim, depth: 0.012, floor: tailLight });
  body.faces(tailLight, 'tailB tailE tailH tailG, tailG tailH tailF tailC');
  // The indicator, across the top of the light.
  body.pair(amber, new THREE.BoxGeometry(0.125, 0.07, 0.012).rotateY(-0.2).translate(0.757, 1.035, -2.435));
  body.bar(gap, 'gate1 gate2', 0.008);
  body.add(trim, new THREE.BoxGeometry(0.17, 0.05, 0.02).translate(0, 1.07, -2.465));

  addOvalsBadge(body, chrome, 0.12, { at: [0, 0.9, -2.464], lean: 0, isRear: true });

  // The cover, with the ribs that hold it up.
  body.faces(cover, 'front0 rail1 rail2 gate1 gate0');
  body.add(cover, new THREE.BoxGeometry(1.5, 0.018, 1.76).translate(0, 1.21, -1.53));
  for (let i = 0; i < 4; i++) {
    body.add(trim, new THREE.BoxGeometry(1.5, 0.012, 0.03).translate(0, 1.223, -0.95 - i * 0.39));
  }
  // The gap behind the cab.
  body.add(gap, new THREE.BoxGeometry(1.58, 0.7, 0.045).translate(0, 0.84, -0.595));

  // Bumper, with the plate in the middle, as in Québec.
  body.add(chrome, new THREE.BoxGeometry(1.64, 0.13, 0.13).translate(0, 0.62, -2.515));
  body.add(trim, new THREE.BoxGeometry(1.4, 0.012, 0.11).translate(0, 0.69, -2.515));
  const onPlate = (width: number, height: number, y: number, depth: number) =>
    body.add(depth > 0.005 ? plateBlue : plate, new THREE.BoxGeometry(width, height, 0.01).translate(0, y, -2.583 - depth));
  onPlate(0.31, 0.15, 0.61, 0);
  onPlate(0.23, 0.05, 0.6, 0.006);
  onPlate(0.1, 0.014, 0.66, 0.006);
}

/** What shows under a truck that sits this high. */
function addChassis(body: Body) {
  for (const arch of ['archA', 'archB'] as const) {
    const edge = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => POINTS[`${arch}${i}` as keyof typeof POINTS]);
    addWheelWell(body, edge as Point[], 0.5);
  }
  addFloor(body, 0.5, -2.44, 2.5, 0.5);
  addFloor(body, 0.82, -0.86, 1.16, 0.485);
  addFloor(body, 0.82, -2.44, -1.94, 0.58);
  addFloor(body, 0.82, 2.22, 2.42, 0.55);
  body.pair(trim, new THREE.BoxGeometry(0.08, 0.12, 4.6).translate(0.42, 0.45, 0));
  for (const z of [REAR_AXLE, FRONT_AXLE]) {
    body.add(trim, new THREE.CylinderGeometry(0.045, 0.045, 1.4, 6).rotateZ(Math.PI / 2).translate(0, WHEEL_RADIUS, z));
    body.add(trim, new THREE.IcosahedronGeometry(0.13).translate(0.08, WHEEL_RADIUS, z));
  }
  body.pair(trim, new THREE.BoxGeometry(0.26, 0.26, 0.012).rotateX(0.12).translate(0.76, 0.4, -1.92));
  body.add(silver, new THREE.CylinderGeometry(0.032, 0.032, 0.4, 8).rotateX(Math.PI / 2).translate(-0.6, 0.45, -2.3));
}

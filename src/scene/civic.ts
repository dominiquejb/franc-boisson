import * as THREE from 'three/webgpu';
import { addFloor, addLetterBadge, addMirrors, addWheels, addWheelWell, createWheel, flat } from './car-parts';
import { LowPoly, type Point } from './low-poly';

/*
 * A low-poly Honda Civic hatchback (EG, 1992 to 1995), in metres, nose towards +Z. It has
 * lived in Québec all its life: hence the wing, the exhaust and the rust.
 */

const WHEEL_RADIUS = 0.29;
const WHEEL_X = 0.752;
const FRONT_AXLE = 1.24;
const REAR_AXLE = -1.33;

const paint = flat(0xb3201c, 0.3);
const rust = flat(0x8a4a1e, 0.95);
const trim = flat(0x101114, 0.6);
const gap = flat(0x1c0504, 1);
const glass = flat(0x141c27, 0.15);
const mesh = flat(0x050506, 0.9);
const lamp = flat(0xe9e6da, 0.2);
const amber = flat(0xe07a1c, 0.3);
const tailLight = flat(0x9c100d, 0.3);
const chrome = flat(0xb9bdc4, 0.25);
const silver = flat(0xa6aab2, 0.35);
const plate = flat(0xe9edf2, 0.6);
const plateBlue = flat(0x1d4fa0, 0.6);

const POINTS = {
  // Bonnet: front edge, a middle row, then the back edge.
  bonnet0: [0, 0.645, 1.955], nose0: [0, 0.585, 1.998],
  hood0: [0, 0.785, 1.48], hood1: [0.36, 0.777, 1.46], hood2: [0.665, 0.748, 1.4],
  cowl0: [0, 0.9, 0.87], cowl1: [0.4, 0.893, 0.83], cowl2: [0.68, 0.872, 0.67],
  // Headlights, from their inner top corner. M and N divide off the indicator.
  lightA: [0.35, 0.642, 1.915], lightB: [0.52, 0.66, 1.86], lightM: [0.66, 0.678, 1.775], lightC: [0.79, 0.698, 1.585],
  lightD: [0.822, 0.6, 1.665], lightN: [0.69, 0.562, 1.835], lightE: [0.54, 0.55, 1.905], lightF: [0.37, 0.552, 1.95],
  // Front bumper: its crest, the grille, a slot on each side, and the bottom edge.
  crest0: [0, 0.525, 2.035], crest1: [0.4, 0.522, 2.005], crest2: [0.68, 0.512, 1.9], crest3: [0.842, 0.505, 1.665],
  mouthA: [0, 0.425, 2.03], mouthB: [0.36, 0.425, 2.002], mouthC: [0.33, 0.31, 1.99], mouthD: [0, 0.305, 2.015],
  slotA: [0.46, 0.425, 1.98], slotB: [0.64, 0.42, 1.912], slotC: [0.64, 0.35, 1.905], slotD: [0.46, 0.35, 1.97],
  low0: [0, 0.205, 1.985], low1: [0.4, 0.205, 1.955], low2: [0.67, 0.205, 1.855], low3: [0.815, 0.205, 1.62],
  // Front wheel arch, from back to front.
  archA0: [0.832, 0.2, 0.91], archA1: [0.845, 0.35, 0.915], archA2: [0.848, 0.53, 1.005], archA3: [0.843, 0.615, 1.15],
  archA4: [0.843, 0.615, 1.33], archA5: [0.846, 0.53, 1.475], archA6: [0.843, 0.35, 1.565], archA7: [0.828, 0.2, 1.57],
  // Side: sill, moulding, crease and shoulder, from front to back.
  sill1: [0.818, 0.2, 0.82], sill2: [0.822, 0.2, -0.4], sill3: [0.824, 0.2, -0.95],
  middle1: [0.847, 0.48, 0.82], middle2: [0.852, 0.49, -0.4], middle3: [0.85, 0.5, -0.95],
  wing1: [0.803, 0.742, 1.24], wing2: [0.8, 0.808, 0.8],
  crease1: [0.836, 0.7, 0.81], crease2: [0.844, 0.74, -0.4], crease3: [0.846, 0.765, -1], crease4: [0.84, 0.77, -1.5],
  shoulder1: [0.755, 0.885, 0.5], shoulder2: [0.788, 0.892, -0.4], shoulder3: [0.785, 0.908, -1.02],
  shoulder4: [0.763, 0.915, -1.42], shoulder5: [0.735, 0.905, -1.66],
  // Rear wheel arch, from front to back.
  archB0: [0.836, 0.2, -1], archB1: [0.848, 0.35, -1.005], archB2: [0.853, 0.53, -1.095], archB3: [0.852, 0.615, -1.24],
  archB4: [0.851, 0.615, -1.42], archB5: [0.85, 0.53, -1.565], archB6: [0.845, 0.35, -1.655], archB7: [0.832, 0.225, -1.66],
  // Windscreen and roof.
  screen0: [0, 0.91, 0.81], screen1: [0.4, 0.903, 0.77], screen2: [0.66, 0.887, 0.6],
  roofA0: [0, 1.285, 0.05], roofA1: [0.38, 1.28, 0.03], roofA2: [0.56, 1.245, -0.02],
  roofB0: [0, 1.342, -0.5], roofB1: [0.39, 1.334, -0.5], roofB2: [0.58, 1.285, -0.5],
  roofC0: [0, 1.328, -1.02], roofC1: [0.39, 1.32, -1.02], roofC2: [0.585, 1.272, -1.02],
  roofD0: [0, 1.272, -1.49], roofD1: [0.39, 1.266, -1.475], roofD2: [0.58, 1.222, -1.43],
  // Door window, then the one behind it, which is longer at the top than at the bottom.
  windowA: [0.748, 0.905, 0.4], windowB: [0.602, 1.21, -0.07], windowC: [0.606, 1.243, -0.43], windowD: [0.768, 0.912, -0.38],
  windowE: [0.768, 0.914, -0.46], windowF: [0.607, 1.243, -0.51], windowG: [0.612, 1.228, -1.14], windowH: [0.628, 1.19, -1.27],
  windowI: [0.745, 0.945, -1.17], windowJ: [0.765, 0.924, -1.09],
  // Hatch: the bottom of its window, then the lights and what lies between them.
  gate0: [0, 0.885, -1.905], gate1: [0.42, 0.885, -1.885], gate2: [0.65, 0.89, -1.805],
  handle0: [0, 0.748, -1.965],
  tailA: [0.4, 0.75, -1.95], tailM: [0.53, 0.753, -1.925], tailB: [0.71, 0.758, -1.865], tailC: [0.812, 0.76, -1.7],
  tailD: [0.838, 0.632, -1.7], tailE: [0.74, 0.612, -1.905], tailN: [0.54, 0.61, -1.96], tailF: [0.4, 0.61, -1.982],
  shelf0: [0, 0.608, -1.995],
  // Rear bumper: its crest, then the bottom edge.
  back0: [0, 0.552, -2.035], back1: [0.42, 0.55, -2.02], back2: [0.75, 0.545, -1.925], back3: [0.848, 0.54, -1.71],
  under0: [0, 0.255, -1.985], under1: [0.42, 0.255, -1.97], under2: [0.71, 0.25, -1.87], under3: [0.825, 0.235, -1.69],
} satisfies Record<string, Point>;

type Body = LowPoly<keyof typeof POINTS>;

export function createCivic(): THREE.Group {
  const body: Body = new LowPoly(POINTS);
  addFront(body);
  addSides(body);
  addCabin(body);
  addRear(body);
  addWing(body);
  addMirrors(body, paint, [0.875, 0.95, 0.41], [0.19, 0.125, 0.11]);
  for (const arch of ['archA', 'archB'] as const) {
    const edge = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => POINTS[`${arch}${i}` as keyof typeof POINTS]);
    addWheelWell(body, edge as Point[], 0.5);
  }
  addFloor(body, 0.5, -1.92, 1.89, 0.235);
  addFloor(body, 0.82, -1, 0.91, 0.215);
  addFloor(body, 0.67, 1.57, 1.8, 0.215);
  addFloor(body, 0.7, -1.85, -1.66, 0.26);

  const car = new THREE.Group().add(body.build());
  const wheel = createWheel({
    radius: WHEEL_RADIUS, width: 0.19, rim: 0.198, spokes: 7, spokeWidth: 0.052, swirl: 0.45, metal: silver,
  });
  addWheels(car, wheel, WHEEL_RADIUS, WHEEL_X, [REAR_AXLE, FRONT_AXLE]);
  return car;
}

function addFront(body: Body) {
  body.faces(paint, `
    bonnet0 lightA hood1 hood0, lightA lightB hood1, lightB lightM hood2 hood1, lightM lightC hood2
    hood0 hood1 cowl1 cowl0, hood1 hood2 cowl2 cowl1
    lightC wing1 hood2, hood2 wing1 wing2 cowl2
    bonnet0 lightA lightF nose0, nose0 lightF crest1 crest0, lightF lightE crest1, lightE lightN crest2 crest1
    lightN lightD crest3 crest2
  `);
  // Bumper, around the grille and slots.
  body.faces(paint, `
    crest0 crest1 mouthB mouthA, crest1 slotA slotD mouthC mouthB, crest1 crest2 slotB slotA
    crest2 low2 slotC slotB, slotD slotC low2 low1, mouthC slotD low1, mouthD mouthC low1 low0
    crest2 crest3 low3 low2
  `);
  const lens = { frame: 0.008, frameMaterial: trim, depth: 0.018 };
  body.recess('lightA lightB lightM lightN lightE lightF', { ...lens, floor: lamp });
  body.recess('lightM lightC lightD lightN', { ...lens, floor: amber });
  body.recessAcross('mouthA mouthB mouthC mouthD', { frame: 0.008, frameMaterial: trim, depth: 0.05, floor: mesh });
  body.recess('slotA slotB slotC slotD', { frame: 0.006, frameMaterial: trim, depth: 0.03, floor: mesh });
  body.add(trim, new THREE.BoxGeometry(0.66, 0.014, 0.03).translate(0, 0.367, 1.99));
  addLetterBadge(body, chrome, 0.066, { at: [0, 0.616, 1.977], lean: 0.62 });
}

function addSides(body: Body) {
  body.faces(paint, `
    lightC lightD archA5 archA4, lightD crest3 archA6 archA5, crest3 low3 archA7 archA6
    lightC archA4 wing1, archA4 archA3 wing1, wing1 archA3 crease1 wing2, archA3 archA2 crease1
    archA2 archA1 middle1 crease1, archA1 archA0 sill1 middle1
    wing2 crease1 shoulder1, cowl2 wing2 shoulder1
    crease1 shoulder1 shoulder2 crease2, crease2 shoulder2 shoulder3 crease3, crease3 shoulder3 shoulder4 crease4
    middle1 crease1 crease2 middle2, middle2 crease2 crease3 middle3
    sill1 middle1 middle2 sill2, sill2 middle2 middle3 sill3
    sill3 middle3 archB1 archB0, middle3 archB2 archB1, middle3 crease3 archB2
    crease3 archB3 archB2, crease3 crease4 archB4 archB3, crease4 archB5 archB4
    crease4 shoulder4 shoulder5 tailC, crease4 tailC tailD archB5
    archB5 tailD back3 archB6, archB6 back3 under3 archB7
  `);
  // Door gaps, moulding, handle and black sill.
  body.bar(gap, 'sill1 middle1 crease1 wing2', 0.007);
  body.bar(gap, 'sill2 middle2 crease2 shoulder2', 0.007);
  body.bar(trim, 'middle1 middle2 middle3', 0.032);
  body.bar(trim, 'sill1 sill2 sill3', 0.035);
  body.pair(trim, new THREE.BoxGeometry(0.02, 0.045, 0.12).translate(0.833, 0.8, -0.26));
  // It always starts behind the rear wheels.
  body.bar(rust, 'archB2 archB3 archB4 archB5 archB6', 0.034);
}

function addCabin(body: Body) {
  body.faces(trim, 'cowl0 cowl1 screen1 screen0, cowl1 cowl2 screen2 screen1');
  body.faces(paint, `
    cowl2 shoulder1 screen2, screen2 shoulder1 windowA, screen2 windowA windowB roofA2
    roofA2 windowB windowC roofB2, roofB2 windowC windowF, roofB2 windowF windowG roofC2
    roofC2 windowG windowH roofD2
    shoulder1 shoulder2 windowD windowA, shoulder2 windowE windowD, shoulder2 shoulder3 windowJ windowE
    shoulder3 shoulder4 windowI windowJ, windowI shoulder4 windowH, windowH shoulder4 shoulder5 roofD2
    roofD2 shoulder5 gate2
    roofA0 roofA1 roofB1 roofB0, roofA1 roofA2 roofB2 roofB1
    roofB0 roofB1 roofC1 roofC0, roofB1 roofB2 roofC2 roofC1
    roofC0 roofC1 roofD1 roofD0, roofC1 roofC2 roofD2 roofD1
  `);
  body.faces(trim, 'windowD windowC windowF windowE');
  const pane = { frame: 0.018, frameMaterial: trim, depth: 0.012, floor: glass };
  body.recessAcross('screen0 screen1 screen2 roofA2 roofA1 roofA0', pane);
  body.recessAcross('roofD0 roofD1 roofD2 gate2 gate1 gate0', { ...pane, frame: 0.035 });
  body.recess('windowA windowB windowC windowD', pane);
  body.recess('windowE windowF windowG windowH windowI windowJ', pane);
}

function addRear(body: Body) {
  body.faces(paint, `
    gate0 gate1 tailA handle0, gate1 gate2 tailB tailM tailA, gate2 shoulder5 tailC tailB
    handle0 tailA tailF shelf0, shelf0 tailF back1 back0, tailF tailN tailE back2 back1, tailE tailD back3 back2
    back0 back1 under1 under0, back1 back2 under2 under1, back2 back3 under3 under2
  `);
  const lens = { frame: 0.007, frameMaterial: trim, depth: 0.012, floor: tailLight };
  body.recess('tailA tailM tailN tailF', lens);
  body.recess('tailM tailB tailE tailN', lens);
  body.recess('tailB tailC tailD tailE', lens);
  // The indicator, along the top of the outer light.
  const turn = new THREE.BoxGeometry(0.15, 0.035, 0.012).rotateY(-0.33).translate(0.625, 0.722, -1.897);
  body.pair(amber, turn);

  addLetterBadge(body, chrome, 0.07, { at: [0, 0.822, -1.934], lean: 0.41, isRear: true });

  // Plate, only at the back, as in Québec.
  const onPlate = (width: number, height: number, y: number, z: number) =>
    new THREE.BoxGeometry(width, height, 0.012).rotateX(0.2).translate(0, y, z);
  body.add(trim, onPlate(0.35, 0.165, 0.685, -1.984));
  body.add(plate, onPlate(0.31, 0.145, 0.685, -1.99));
  body.add(plateBlue, onPlate(0.23, 0.05, 0.675, -1.997));
  body.add(plateBlue, onPlate(0.1, 0.014, 0.733, -1.985));

  // The exhaust, about as wide as the engine.
  const pipe = (material: THREE.Material, radius: number, length: number, z: number) =>
    body.add(material, new THREE.CylinderGeometry(radius, radius, length, 10).rotateX(Math.PI / 2 - 0.08).translate(-0.46, 0.235, z));
  pipe(chrome, 0.065, 0.32, -1.94);
  pipe(mesh, 0.054, 0.01, -2.1);
}

/** A bolted-on wing. It adds at least 30 horsepower. */
function addWing(body: Body) {
  const blade = new THREE.Shape([[-1.4, 1.425], [-1.45, 1.445], [-1.68, 1.475], [-1.69, 1.462], [-1.46, 1.42]]
    .map(([z, y]) => new THREE.Vector2(-z, y)));
  // Drawn from the side, then turned to run across the car.
  const across = new THREE.ExtrudeGeometry(blade, { depth: 1.24, bevelEnabled: false });
  body.add(trim, across.translate(0, 0, -0.62).rotateY(Math.PI / 2));
  body.pair(trim, new THREE.BoxGeometry(0.014, 0.13, 0.33).rotateX(0.1).translate(0.625, 1.445, -1.55));
  body.pair(trim, new THREE.BoxGeometry(0.022, 0.24, 0.09).rotateX(-0.2).translate(0.36, 1.34, -1.51));
}

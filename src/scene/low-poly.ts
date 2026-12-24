import * as THREE from 'three/webgpu';

/*
 * Tools for modelling low-poly cars by hand, as flat faces between named points.
 * Cars are symmetrical, so only the +X half is described and the rest is mirrored.
 */

export type Point = [x: number, y: number, z: number];

/** How to sink a part, such as a window or a grille, into the body. */
interface Recess {
  /** Width of the frame around it, and what it's made of. */
  frame: number;
  frameMaterial: THREE.Material;
  depth: number;
  wall?: THREE.Material;
  floor: THREE.Material;
}

const mirror = (p: THREE.Vector3) => new THREE.Vector3(-p.x, p.y, p.z);

/** Collects faces by material, so that each material ends up as one mesh. */
export class LowPoly<Name extends string> {
  private readonly triangles = new Map<THREE.Material, number[]>();

  constructor(private readonly points: Record<Name, Point>) {}

  build(): THREE.Group {
    const group = new THREE.Group();
    for (const [material, positions] of this.triangles) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      group.add(new THREE.Mesh(geometry, material));
    }
    return group;
  }

  /**
   * Adds faces, given as lists of points, on both sides. They face away from the car, or
   * from `inside` for a part that sticks out of it.
   */
  faces(material: THREE.Material, faces: string, inside?: Point) {
    for (const face of faces.trim().split(/\s*[,\n]\s*/)) {
      const corners = this.outwards(this.find(face), inside);
      this.polygon(material, corners);
      this.polygon(material, corners.map(mirror).reverse());
    }
  }

  /** Sinks a part into the opening between these points, on both sides. */
  recess(names: string, options: Recess) {
    const corners = this.outwards(this.find(names));
    this.sink(corners, options);
    this.sink(corners.map(mirror).reverse(), options);
  }

  /** The same for an opening across the middle. Its points start and end there. */
  recessAcross(names: string, options: Recess) {
    const half = this.find(names);
    const isCentral = (p: THREE.Vector3) => p.x === 0;
    const other = half.filter((p) => !isCentral(p)).map(mirror).reverse();
    this.sink(this.outwards([...half, ...other]), options);
  }

  /** Runs a thin square bar through points, on both sides. */
  bar(material: THREE.Material, names: string, width: number) {
    const path = this.find(names);
    for (let i = 0; i + 1 < path.length; i++) {
      const length = path[i].distanceTo(path[i + 1]);
      const bar = new THREE.BoxGeometry(width, width, length + width / 2);
      const pose = new THREE.Object3D();
      pose.position.lerpVectors(path[i], path[i + 1], 0.5);
      pose.lookAt(path[i + 1]);
      pose.updateMatrix();
      this.pair(material, bar.applyMatrix4(pose.matrix));
    }
  }

  add(material: THREE.Material, geometry: THREE.BufferGeometry) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const list = this.list(material);
    for (const value of flat.getAttribute('position').array) list.push(value);
  }

  /** Adds a part and its mirror image. */
  pair(material: THREE.Material, geometry: THREE.BufferGeometry) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    this.add(material, flat);
    const { array } = flat.getAttribute('position');
    const list = this.list(material);
    for (let i = 0; i < array.length; i += 9) {
      for (const j of [0, 6, 3]) list.push(-array[i + j], array[i + j + 1], array[i + j + 2]);
    }
  }

  private find(names: string) {
    return names.trim().split(/\s+/).map((name) => {
      const point = this.points[name as Name];
      if (!point) throw new Error(`Unknown point ${name}`);
      return new THREE.Vector3(...point);
    });
  }

  /** Orders the corners of a face so that it faces away from `from`, or else the middle of the car. */
  private outwards(corners: THREE.Vector3[], from?: Point) {
    const centre = average(corners);
    const inside = new THREE.Vector3(...(from ?? [0, 0.45, THREE.MathUtils.clamp(centre.z, -1.2, 1.2)]));
    return normalOf(corners).dot(centre.sub(inside)) < 0 ? [...corners].reverse() : corners;
  }

  private sink(corners: THREE.Vector3[], { frame, frameMaterial, depth, wall, floor }: Recess) {
    const normal = normalOf(corners);
    const rim = shrink(corners, normal, frame);
    const bottom = shrink(rim, normal, depth * 0.35).map((p) => p.addScaledVector(normal, -depth));
    for (let i = 0; i < corners.length; i++) {
      const next = (i + 1) % corners.length;
      this.polygon(frameMaterial, [corners[i], corners[next], rim[next], rim[i]]);
      this.polygon(wall ?? frameMaterial, [rim[i], rim[next], bottom[next], bottom[i]]);
    }
    this.polygon(floor, bottom);
  }

  private polygon(material: THREE.Material, corners: THREE.Vector3[]) {
    const normal = normalOf(corners);
    const across = corners[1].clone().sub(corners[0]).normalize();
    const up = normal.clone().cross(across);
    const flat = corners.map((p) => new THREE.Vector2(p.dot(across), p.dot(up)));
    const list = this.list(material);
    for (const triangle of THREE.ShapeUtils.triangulateShape(flat, [])) {
      for (const i of triangle) list.push(...corners[i].toArray());
    }
  }

  private list(material: THREE.Material) {
    let list = this.triangles.get(material);
    if (!list) this.triangles.set(material, (list = []));
    return list;
  }
}

function average(points: THREE.Vector3[]) {
  return points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
}

/** The average direction that a face points in, even if it isn't quite flat. */
function normalOf(corners: THREE.Vector3[]) {
  const normal = new THREE.Vector3();
  corners.forEach((p, i) => normal.add(p.clone().cross(corners[(i + 1) % corners.length])));
  return normal.normalize();
}

/** Moves the edges of a face inwards. */
function shrink(corners: THREE.Vector3[], normal: THREE.Vector3, distance: number) {
  return corners.map((p, i) => {
    const before = p.clone().sub(corners[(i + corners.length - 1) % corners.length]).normalize();
    const after = corners[(i + 1) % corners.length].clone().sub(p).normalize();
    const [a, b] = [before, after].map((edge) => normal.clone().cross(edge));
    // Sharp corners would otherwise shoot across the face.
    const reach = distance / Math.max(0.35, 1 + a.dot(b));
    return p.clone().addScaledVector(a.add(b), reach);
  });
}

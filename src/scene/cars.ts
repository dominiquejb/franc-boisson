import * as THREE from 'three/webgpu';
import { createBmw440i } from './bmw-440i';
import { createCivic } from './civic';
import { createTacoma } from './tacoma';

/**
 * Cars parked side by side along X, with their noses towards +Z. Move one,
 * and its solid part in crates/core/src/layout.rs has to follow.
 */
export function createParkedCars(): THREE.Group {
  const parked: [car: THREE.Group, x: number, z: number, turn: number][] = [
    [createBmw440i(), 0.1, 0.3, 0.1],
    [createCivic(), 2.75, 0, -0.05],
    [createTacoma(), 5.4, -0.4, 0.07],
  ];
  const cars = new THREE.Group();
  for (const [car, x, z, turn] of parked) {
    car.position.set(x, 0, z);
    car.rotation.y = turn;
    cars.add(car);
  }
  return cars;
}

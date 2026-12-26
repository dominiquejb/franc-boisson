import * as THREE from 'three/webgpu';
import type { Game } from './wasm/game';

/** How far away someone can still drop onto a bench, in metres. */
const REACH = 1.4;
/** Closer than this, someone's on it already. */
const TAKEN = 0.3;
/** Looking this much towards a bench, as a cosine, means it may be about the bench. */
const LOOKING = 0.75;

/** Finds the player a place to sit. */
export class Benches {
  /** Where friends are sitting. */
  taken: THREE.Vector3[] = [];
  private readonly spots: THREE.Vector3[] = [];
  private readonly look = new THREE.Vector3();
  private readonly to = new THREE.Vector3();

  constructor(
    private readonly game: Game,
    private readonly camera: THREE.Camera,
  ) {
    const numbers = game.spots();
    for (let i = 0; i < numbers.length; i += 2) this.spots.push(new THREE.Vector3(numbers[i], 0, numbers[i + 1]));
  }

  /** The nearest free place, by number. */
  get nearest() {
    const { game } = this;
    const [x, z] = [game.player_x(), game.player_z()];
    let nearest: number | undefined;
    let least = REACH;
    this.spots.forEach((spot, i) => {
      const distance = Math.hypot(spot.x - x, spot.z - z);
      if (distance >= least || this.taken.some((friend) => Math.hypot(friend.x - spot.x, friend.z - spot.z) < TAKEN)) return;
      nearest = i;
      least = distance;
    });
    return nearest;
  }

  /** What the player can do about benches from here, if they seem interested. */
  get prompt() {
    const { game } = this;
    if (game.spot() !== undefined || game.held_log() !== undefined) return;
    const { nearest } = this;
    if (nearest === undefined) return;
    if (!game.has_to_sit(game.my_seat())) {
      this.camera.getWorldDirection(this.look);
      this.to.copy(this.spots[nearest]).setY(0.47).sub(this.camera.position).normalize();
      if (this.look.dot(this.to) < LOOKING) return;
    }
    return 'E to sit down';
  }
}

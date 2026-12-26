import * as THREE from 'three/webgpu';
import { find } from './dom';

const NAME_KEY = 'player-name';
export const DEFAULT_NAME = 'Player 1';

/** The camera swings gently from side to side here, with the fire in front and the cabin behind. */
const VIEW = { angle: 0.6, swing: 0.22, period: 40, distance: 5.4, height: 1.75 };
const TARGET = new THREE.Vector3(-0.9, 0.95, -1.6);
/** The cooler's right-hand corner, which has to stay in the picture. */
const COOLER_EDGE = new THREE.Vector3(4.25, 0.35, -0.52);
const UP = new THREE.Vector3(0, 1, 0);
/** How long the camera takes to reach the player's eyes after starting. */
const ARRIVAL_SECONDS = 1.4;

/** The start menu, shown over the campsite until the player presses START. */
export class Menu {
  playerName = localStorage.getItem(NAME_KEY) ?? '';
  private readonly root = find('#menu');
  private readonly input = find<HTMLInputElement>('#player-name');
  private readonly button = find<HTMLButtonElement>('#start');
  private readonly isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly lastPosition = new THREE.Vector3();
  private readonly lastTurn = new THREE.Quaternion();
  private readonly edge = new THREE.Vector3();
  private arrival = 0;
  private open = true;

  /** Call once the game is ready to be played. */
  constructor(onStart: () => void) {
    this.input.value = this.playerName;
    this.input.placeholder = DEFAULT_NAME;
    // An invite says something else.
    if (!this.button.dataset.invited) this.button.textContent = 'START';
    this.button.disabled = false;
    find('#menu form').addEventListener('submit', (event) => {
      event.preventDefault();
      if (!this.open) return;
      const name = this.input.value.trim();
      localStorage.setItem(NAME_KEY, name);
      this.playerName = name || DEFAULT_NAME;
      this.open = false;
      this.root.classList.add('closed');
      // Takes the focus away too, or walking would type into the name.
      this.root.inert = true;
      onStart();
    });
  }

  /** For after refreshing the page, even if they were still typing. */
  keepName() {
    if (this.open) localStorage.setItem(NAME_KEY, this.input.value.trim());
  }

  get isOpen() {
    return this.open;
  }

  /** Points the camera at the campsite while the menu is open. `adjust` can still move it. */
  frame(camera: THREE.PerspectiveCamera, elapsed: number, adjust: () => void) {
    const swing = this.isStill ? 0 : Math.sin((elapsed / VIEW.period) * Math.PI * 2);
    const angle = VIEW.angle + VIEW.swing * swing;
    // Further back in a tall window, which shows less from side to side.
    const distance = VIEW.distance * Math.max(1, (0.95 / camera.aspect) ** 0.7);
    camera.position.set(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(distance);
    camera.position.y = VIEW.height;
    camera.lookAt(TARGET);
    camera.updateMatrixWorld();
    // Turned right if need be, until the cooler fits.
    const { x, z } = camera.worldToLocal(this.edge.copy(COOLER_EDGE));
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const excess = Math.atan2(x, -z) - Math.atan(halfWidth * 0.93);
    if (excess > 0) camera.rotateOnWorldAxis(UP, -excess);
    adjust();
    this.lastPosition.copy(camera.position);
    this.lastTurn.copy(camera.quaternion);
  }

  /** Eases from the menu's view to wherever the player is looking. Call after moving the camera. */
  arrive(camera: THREE.Camera, delta: number) {
    if (this.isStill || this.arrival >= 1) return;
    this.arrival = Math.min(1, this.arrival + delta / ARRIVAL_SECONDS);
    const away = 1 - THREE.MathUtils.smootherstep(this.arrival, 0, 1);
    camera.position.lerp(this.lastPosition, away);
    camera.quaternion.slerp(this.lastTurn, away);
    camera.updateMatrixWorld();
  }
}

import * as THREE from 'three/webgpu';
import { Character } from './characters/character';
import { LIMITS, type Look, lookFrom, SEEDS } from './characters/looks';
import { isNamed, lookOf, simplify } from './characters/named';
import { sliderRow } from './characters/rows';
import { toAddress } from './characters/saved';
import { Traits } from './characters/traits';
import { find, setText } from './dom';
import { DEFAULT_NAME } from './menu';

/** The looks people made themselves, by name. */
const KEY = 'looks';
/** Between the fire and the bench, left of the menu. */
const SPOT = new THREE.Vector3(-1.4, 0, 1.6);
/** Up close, the fire is behind the camera, and lights them from the front. */
const CLOSE_UP = { angle: 1.85, distance: 1.9, height: 1.2, target: 0.98, width: 1.3 };
const UP = new THREE.Vector3(0, 1, 0);
/** The player's own light, up close. By firelight alone, every colour is orange. */
const LAMP = { intensity: 8, color: new THREE.Color(0xffffff) };
/** Enough for a smile. */
const DRUNK = 0.25;
const BEERS_TO_THE_FLOOR = 8;

/** The player by the fire on the start menu, as friends will see them, and the page to change them. */
export class Mirror {
  private readonly root = find('#mirror');
  private readonly panel = find('#mirror-panel');
  private readonly menu = find('#menu');
  private readonly input = find<HTMLInputElement>('#player-name');
  private readonly button = find<HTMLButtonElement>('#open-mirror');
  private readonly saved = readLooks();
  private readonly traits: Traits;
  private readonly drunk: ReturnType<typeof sliderRow>;
  private body?: Character;
  private look!: Look;
  private isStale = false;
  private isOpen = false;
  /** From 0, the menu's view, to 1, up close. */
  private closeness = 0;
  /** How far they've been turned around by hand. */
  private turn = 0;
  private drunkenness = DRUNK;
  private readonly usualLamp: typeof LAMP;
  private readonly from = new THREE.Vector3();
  private readonly fromTurn = new THREE.Quaternion();
  private readonly target = new THREE.Vector3();

  /** Call once the menu has filled in the name. */
  constructor(
    private readonly scene: THREE.Scene,
    private readonly lantern: THREE.PointLight,
  ) {
    this.usualLamp = { intensity: lantern.intensity, color: lantern.color.clone() };
    this.traits = new Traits(find('#mirror-traits'), LIMITS, () => lookOf(this.name), (change) => this.choose({ ...this.look, ...change }));
    this.drunk = sliderRow('Try it drunk', { min: 0, max: 1 }, (value) => (this.drunkenness = value), () => this.sober());
    find('#mirror-drunk').append(this.drunk.element);
    this.sober();
    this.input.addEventListener('input', () => this.meet());
    this.button.addEventListener('click', () => this.toggle(true));
    find('#close-mirror').addEventListener('click', () => this.toggle(false));
    find('#mirror-random').addEventListener('click', () => this.choose(lookFrom(Math.floor(Math.random() * SEEDS))));
    find('#mirror-reset').addEventListener('click', () => {
      this.saved.delete(simplify(this.name));
      this.keep();
      this.meet();
    });
    window.addEventListener('keydown', ({ code }) => {
      if (code === 'Escape' && this.isOpen) this.toggle(false);
    });
    this.root.addEventListener('pointerdown', (event) => {
      if (event.target === this.root) this.root.setPointerCapture(event.pointerId);
    });
    this.root.addEventListener('pointermove', (event) => {
      if (this.root.hasPointerCapture(event.pointerId)) this.turn += event.movementX * 0.012;
    });
    this.meet();
  }

  /** What to tell friends, unless they can tell from the name. */
  get chosen() {
    return isNamed(this.name) ? undefined : this.saved.get(simplify(this.name));
  }

  private get name() {
    return this.input.value.trim() || DEFAULT_NAME;
  }

  /** Moves the menu's camera closer while they're being changed. */
  frame(camera: THREE.PerspectiveCamera, delta: number) {
    this.closeness = THREE.MathUtils.damp(this.closeness, Number(this.isOpen), 5, delta);
    if (this.closeness < 0.001) return;
    this.from.copy(camera.position);
    this.fromTurn.copy(camera.quaternion);
    // In the middle of what the panel leaves free.
    const covered = this.panel.offsetWidth / window.innerHeight;
    const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(CLOSE_UP.distance, CLOSE_UP.width / (2 * slope * Math.max(0.2, camera.aspect - covered)));
    this.target.copy(SPOT).setY(CLOSE_UP.target);
    camera.position.set(Math.sin(CLOSE_UP.angle), 0, Math.cos(CLOSE_UP.angle)).multiplyScalar(distance).add(SPOT).setY(CLOSE_UP.height);
    camera.lookAt(this.target);
    camera.rotateOnWorldAxis(UP, -Math.atan(covered * slope));
    const share = THREE.MathUtils.smoothstep(this.closeness, 0, 1);
    this.light(share);
    camera.position.lerpVectors(this.from, camera.position, share);
    camera.quaternion.slerpQuaternions(this.fromTurn, camera.quaternion.clone(), share);
    camera.updateMatrixWorld();
  }

  update(delta: number, camera: THREE.Camera) {
    if (this.isStale) this.rebuild();
    const { body } = this;
    if (!body) return;
    if (!this.isOpen) this.turn = THREE.MathUtils.damp(this.turn, 0, 4, delta);
    // The menu's camera swings around them, and they don't take their eyes off it.
    body.rotation.y = Math.atan2(camera.position.x - SPOT.x, camera.position.z - SPOT.z) + this.turn;
    body.lookAtPoint.copy(camera.position);
    body.drunkenness = this.drunkenness;
    body.setStaff(Math.round(this.drunkenness * BEERS_TO_THE_FLOOR));
    body.updateMatrixWorld();
    body.update(delta);
  }

  /** Once the game starts, the player is behind those eyes. */
  leave() {
    this.toggle(false);
    this.isStale = false;
    this.light(0);
    this.body?.removeFromParent();
    this.body?.dispose();
    this.body = undefined;
  }

  private light(share: number) {
    this.lantern.intensity = THREE.MathUtils.lerp(this.usualLamp.intensity, LAMP.intensity, share);
    this.lantern.color.lerpColors(this.usualLamp.color, LAMP.color, share);
  }

  /** Whoever has the name that's typed in. */
  private meet() {
    this.look = lookOf(this.name, this.chosen);
    this.isStale = true;
    this.traits.show(this.look);
    const isTheirs = isNamed(this.name);
    this.button.disabled = isTheirs;
    setText(this.button, isTheirs ? 'That face is not for changing' : 'Change my face');
    setText(find('#mirror h2'), this.name);
  }

  private choose(look: Look) {
    this.saved.set(simplify(this.name), toAddress(look));
    this.keep();
    this.meet();
  }

  private keep() {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(this.saved)));
  }

  private rebuild() {
    this.isStale = false;
    const before = this.body;
    this.body = new Character(this.look);
    this.body.position.copy(SPOT);
    if (before) this.body.takeOver(before);
    before?.removeFromParent();
    before?.dispose();
    this.scene.add(this.body);
  }

  private sober() {
    this.drunkenness = DRUNK;
    this.drunk.show(DRUNK);
  }

  private toggle(isOpen: boolean) {
    if (isOpen === this.isOpen) return;
    this.isOpen = isOpen;
    this.root.hidden = !isOpen;
    this.menu.classList.toggle('behind', isOpen);
    // At the top of the page, or it would open scrolled down.
    if (isOpen) find('#mirror-random').focus();
    else {
      this.sober();
      this.button.focus();
    }
  }
}

function readLooks(): Map<string, string> {
  try {
    const saved: Record<string, unknown> = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return new Map(Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  } catch {
    // Somebody else's idea of a look.
    return new Map();
  }
}

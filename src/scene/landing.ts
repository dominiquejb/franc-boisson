import * as THREE from 'three/webgpu';
import type { Game } from '../wasm/game';
import type { Logs } from './logs';

/** Cool and pale, to stand out from the wood and the flames. */
const COLOR = 0xb9d2ff;
/** Closer than this in metres, the log itself says enough. */
const CLOSE = 0.04;
/** Only edges sharper than this in degrees are drawn, which leaves out the facets of the bark. */
const SHARP = 40;

/** A faint outline of where the held log would land, as depth is hard to judge at night. */
export class Landing extends THREE.Group {
  private readonly fill = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.1, depthWrite: false }),
  );
  private readonly edges = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: COLOR, transparent: true, opacity: 0.6, depthWrite: false }),
  );
  private shown: number | undefined;

  constructor(
    private readonly game: Game,
    private readonly logs: Logs,
  ) {
    super();
    this.add(this.fill, this.edges);
    this.visible = false;
  }

  /** Call after updating the logs. */
  update() {
    const log = this.game.held_log();
    const drop = log === undefined ? undefined : this.game.held_drop();
    this.visible = drop !== undefined && drop > CLOSE;
    // Taken up again later, the same number can be another log, after a restart.
    if (log === undefined) this.shown = undefined;
    if (!this.visible || log === undefined) return;
    if (log !== this.shown) this.takeShapeOf(log);
    const pose = this.logs.poseOf(log);
    this.position.copy(pose.position);
    this.position.y -= drop!;
    this.quaternion.copy(pose.quaternion);
    this.scale.copy(pose.scale);
  }

  private takeShapeOf(log: number) {
    this.shown = log;
    this.fill.geometry.dispose();
    this.edges.geometry.dispose();
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(this.game.log_positions(log), 3));
    this.fill.geometry = shape;
    this.edges.geometry = new THREE.EdgesGeometry(shape, SHARP);
  }
}

import * as THREE from 'three/webgpu';
import type { Benches } from './benches';
import type { Controls } from './controls';
import { Chat } from './chat';
import { find, setText } from './dom';
import type { Drinking } from './drinking';
import { DEFAULT_NAME } from './menu';
import { copyLink, createRoomCode, invitedTo } from './net/invite';
import { MAX_PLAYERS, type Person } from './net/protocol';
import { hasServer, Room, type Trouble } from './net/room';
import type { Cooler } from './scene/cooler';
import { Friend, packPose, unpackPose } from './scene/friend';
import type { Logs } from './scene/logs';
import { formatPoints } from './scoring';
import type { FriendSounds } from './sound/friends';
import type { Game } from './wasm/game';

/** Seconds between two messages. The server drops anyone who's quiet for twelve. */
const POSE_SECONDS = 0.1;
const FIRE_SECONDS = 0.1;
/** Even when standing still. */
const SIGN_OF_LIFE_SECONDS = 2;

/** Where people start, in metres beside the first one, so nobody wakes up in someone's head. */
const ELBOW_ROOM = [0, 1, -1, 2, -2, 3];

const TROUBLES: Record<Trouble, string> = {
  full: `That campfire is full: ${MAX_PLAYERS} players is the most. You're playing alone.`,
  replaced: 'You joined again from another tab, so this one is playing alone.',
  unreachable: "Can't reach your friends' campfire right now. You're playing alone. Reload to try again.",
};

/**
 * Playing with friends. Whoever's turn it is runs the campfire and sends it to the others.
 * See MULTIPLAYER.md.
 */
export class Multiplayer {
  private room?: Room;
  private code = hasServer ? invitedTo() : undefined;
  private name = '';
  private look?: string;
  private hasStarted = false;
  private isIn = false;
  private hasArrived = false;
  /** The next campfire replaces ours, whoever's turn we think it is. */
  private isNewcomer = false;
  private isOtherVersion = false;
  private trouble = '';
  private readonly people = new Map<number, Person>();
  private readonly friends = new Map<number, Friend>();
  private readonly rows = new Map<number, HTMLElement>();
  private readonly list = find('#people');
  private readonly notice = find('#notice');
  private sincePose = 0;
  private sinceChange = 0;
  private sinceFire = 0;
  private lastPose = new Float32Array();
  private wasMyTurn = true;

  /** Without it, friends are as quiet as ghosts. */
  sounds?: FriendSounds;

  private readonly chat: Chat;
  private knowsChat = false;

  /**
   * `onNewFire` is called when all logs have changed shape. `isPlaying` is false in a menu, where
   * Enter does other things.
   */
  constructor(
    private readonly game: Game,
    private readonly logs: Logs,
    private readonly cooler: Cooler,
    private readonly benches: Benches,
    private readonly scene: THREE.Scene,
    private readonly onNewFire: () => void,
    private readonly onMyTurn: () => void,
    private readonly onOtherVersion: () => void,
    isPlaying: () => boolean,
  ) {
    this.chat = new Chat(() => isPlaying() && this.hasCompany, (text) => {
      this.room?.say(text);
      this.chat.add(text, this.myName);
    });
    for (const button of document.querySelectorAll<HTMLButtonElement>('.invite')) {
      button.hidden = !hasServer;
      if (this.code) button.textContent = 'Copy the invite link';
      button.addEventListener('click', () => void this.invite(button));
    }
    find('#invited').hidden = !this.code;
    if (this.code) Object.assign(find('#start'), { textContent: 'JOIN THE FIRE' }).dataset.invited = 'true';
    // Someone pasted another invite into the address bar.
    window.addEventListener('hashchange', () => location.reload());
  }

  /** In a room, or on the way back to it. */
  get isOn() {
    return this.room !== undefined;
  }

  /** The campfire stands still until the connection is back. */
  get isWaiting() {
    return this.isOn && (!this.isIn || this.isNewcomer);
  }

  /** The others are on another version, so there's no way back to their tower with this one. */
  get isLeftBehind() {
    return this.isOtherVersion;
  }

  /** With somebody else around. */
  get hasCompany() {
    return this.people.size > 1;
  }

  /** Who has the turn, unless it's you or you're alone. */
  get otherPlayer() {
    if (!this.hasCompany || this.game.is_my_turn()) return;
    return this.nameOf(this.game.current_seat());
  }

  /** What the others call you: the server numbers those without a name. */
  get myName() {
    return this.people.get(this.game.my_seat())?.name;
  }

  /** Who the next turn waits for, other than you. */
  get standing() {
    const { game } = this;
    return [...this.people.values()].filter(({ seat }) => seat !== game.my_seat() && game.has_to_sit(seat)).map(({ name }) => name);
  }

  nameOf(seat: number) {
    return this.people.get(seat)?.name ?? `Player ${seat + 1}`;
  }

  /** Call once the player has a name, and a look unless it comes from the name. */
  start(name: string, look?: string) {
    // The server numbers those without a name.
    this.name = name === DEFAULT_NAME ? '' : name;
    this.look = look;
    this.hasStarted = true;
    this.connect();
  }

  /** Returns false when playing alone, so that the game can restart by itself. */
  restart() {
    if (!this.isOn) return false;
    this.room!.askForRestart();
    return true;
  }

  /** Call after advancing the simulation. */
  update(delta: number, camera: THREE.Camera, controls: Controls, drinking: Drinking) {
    const { game } = this;
    if (this.isIn && !this.isNewcomer) {
      const isMyTurn = game.is_my_turn();
      this.sinceFire += delta;
      const isPassed = this.wasMyTurn && !isMyTurn;
      if (isPassed || (isMyTurn && this.sinceFire > FIRE_SECONDS)) this.sendFire(isPassed);
      if (isMyTurn && !this.wasMyTurn && this.hasCompany) this.onMyTurn();
      this.wasMyTurn = isMyTurn;
      this.sendPose(delta, camera, controls, drinking);
    }
    const carried = game.carried_log();
    for (const [seat, friend] of this.friends) {
      const isCarrying = carried !== undefined && seat === game.current_seat();
      game.set_sitting(seat, friend.seat !== undefined);
      friend.update(delta, camera, isCarrying ? this.logs.poseOf(carried) : undefined);
    }
    this.benches.taken = [...this.friends.values()].flatMap((friend) => friend.seat ?? []);
    this.cooler.isHeldOpen = [...this.friends.values()].some((friend) => friend.hasCoolerOpen);
    const theirs = game.is_my_turn() ? undefined : carried;
    this.sounds?.update(
      delta, this.isIn && !this.isNewcomer, camera, this.friends.values(),
      theirs, theirs === undefined ? undefined : this.logs.poseOf(theirs).position,
    );
    this.show();
  }

  private connect() {
    if (this.room || !this.code) return;
    this.trouble = '';
    this.room = new Room(this.code, this.name, this.look, {
      onMessage: (message) => {
        if (message.type === 'welcome') this.enter(message.seat, message.people, message.hasFire);
        if (message.type === 'joined') {
          this.meet(message.person);
          this.count();
        }
        if (message.type === 'said') this.chat.add(message.text, this.nameOf(message.seat));
        if (message.type === 'left') {
          this.forget(message.seat);
          // They left before we got to see their fire.
          if (!this.hasCompany) this.isNewcomer = false;
          this.count();
        }
        if (message.type === 'restart') {
          this.game.restart(message.seed);
          this.count();
          this.onNewFire();
          // Whoever starts sends it to those who are just coming in.
          this.wasMyTurn = this.game.is_my_turn();
          this.sinceFire = Infinity;
        }
      },
      onPose: (seat, values) => {
        const pose = unpackPose(values);
        const friend = this.friends.get(seat);
        if (!pose || !friend) return;
        friend.hear(pose);
        this.cooler.share(pose.gone);
        // On our turn, the logs are ours, and we've heard them already.
        if (!this.game.is_my_turn()) this.sounds?.hearHits(pose.hits);
      },
      onFire: (bytes) => this.load(bytes),
      onLost: () => (this.isIn = false),
      onOtherVersion: () => {
        this.isIn = false;
        this.isOtherVersion = true;
        this.onOtherVersion();
      },
      onTrouble: (trouble) => this.giveUp(trouble),
    });
  }

  private enter(seat: number, people: Person[], hasFire: boolean) {
    const { game } = this;
    for (const known of [...this.people.keys()]) this.forget(known);
    game.join(seat);
    game.take_seat(seat);
    if (!this.hasArrived) game.walk(ELBOW_ROOM[seat], 0);
    this.hasArrived = true;
    for (const person of people) this.meet(person);
    this.isIn = true;
    this.isOtherVersion = false;
    this.isNewcomer = hasFire || people.length > 1;
    if (!this.isNewcomer) this.count();
    this.sinceFire = 0;
    this.sinceChange = Infinity;
  }

  private load(bytes: Uint8Array) {
    const { game } = this;
    // Our own is newer.
    if (!this.isNewcomer && game.is_my_turn()) return;
    const seed = game.seed();
    if (!game.load(bytes)) return;
    this.count();
    // Coming in isn't the same as getting the turn from somebody.
    if (this.isNewcomer) this.wasMyTurn = game.is_my_turn();
    this.isNewcomer = false;
    if (game.seed() !== seed) this.onNewFire();
  }

  /** Makes the game agree with the server about who's here. Everyone does the same. */
  private count() {
    const { game, people } = this;
    if (people.size === 0) return;
    for (const seat of people.keys()) if (!game.is_here(seat)) game.join(seat);
    for (let seat = 0; seat < game.seat_count(); seat++) if (!people.has(seat)) game.leave(seat);
  }

  private meet(person: Person) {
    this.forget(person.seat);
    this.people.set(person.seat, person);
    if (person.seat === this.game.my_seat()) return;
    if (!this.knowsChat) this.chat.add('Press Enter to say something.');
    this.knowsChat = true;
    const friend = new Friend(person);
    this.friends.set(person.seat, friend);
    this.scene.add(friend);
    // They haven't seen us yet.
    this.sinceChange = Infinity;
  }

  private forget(seat: number) {
    this.people.delete(seat);
    this.friends.get(seat)?.dispose();
    this.friends.delete(seat);
    this.game.set_sitting(seat, false);
    this.rows.get(seat)?.remove();
    this.rows.delete(seat);
  }

  private giveUp(trouble: Trouble) {
    this.trouble = TROUBLES[trouble];
    this.room = undefined;
    this.isIn = this.isNewcomer = this.isOtherVersion = false;
    const me = this.game.my_seat();
    for (const seat of [...this.people.keys()]) this.forget(seat);
    for (let seat = 0; seat < this.game.seat_count(); seat++) if (seat !== me) this.game.leave(seat);
  }

  private sendFire(isPassed: boolean) {
    this.sinceFire = 0;
    this.room!.sendFire(this.game.save() as Uint8Array<ArrayBuffer>, isPassed);
  }

  private sendPose(delta: number, camera: THREE.Camera, controls: Controls, drinking: Drinking) {
    this.sincePose += delta;
    this.sinceChange += delta;
    if (this.sincePose < POSE_SECONDS) return;
    const { game } = this;
    const pose = packPose({
      x: game.player_x(),
      y: controls.jumpHeight,
      z: game.player_z(),
      yaw: camera.rotation.y,
      pitch: camera.rotation.x,
      drunkenness: game.drunkenness(),
      cans: game.beers_finished(),
      beer: game.beer_left() === undefined ? -1 : drinking.beer,
      isOpen: game.beer_is_open(),
      isDrinking: drinking.isDrinking,
      hasCoolerOpen: this.cooler.isOpenedHere,
      isSitting: game.spot() !== undefined,
      gone: this.cooler.gone,
      hits: this.sounds?.takeHits() ?? [],
    });
    const isSame = pose.every((value, i) => Math.abs(value - this.lastPose[i]) < 1e-3);
    if (isSame && this.sinceChange < SIGN_OF_LIFE_SECONDS) return;
    this.sincePose = this.sinceChange = 0;
    this.lastPose = pose;
    this.room!.sendPose(pose);
  }

  private async invite(button: HTMLButtonElement) {
    this.code ??= createRoomCode();
    const isCopied = await copyLink();
    button.textContent = isCopied ? 'Link copied! Send it to your friends' : 'Send your friends the address of this page';
    if (this.hasStarted) this.connect();
  }

  private get waitingFor() {
    if (this.isOtherVersion) return 'Your friends are on the old version. You get in with their next fire.';
    return this.people.size > 0 ? 'Connection lost. Coming back…' : 'Walking to the campfire…';
  }

  private show() {
    const text = this.trouble || (this.isWaiting ? this.waitingFor : '');
    setText(this.notice, text);
    this.list.hidden = !this.hasCompany;
    if (!this.hasCompany) return;
    for (const { seat, name } of this.people.values()) {
      let row = this.rows.get(seat);
      if (!row) {
        row = document.createElement('li');
        row.append(document.createElement('span'), document.createElement('span'));
        row.style.order = String(seat);
        this.rows.set(seat, row);
        this.list.append(row);
      }
      row.classList.toggle('current', seat === this.game.current_seat());
      row.classList.toggle('sitting', this.game.is_sitting(seat));
      row.classList.toggle('standing', this.game.has_to_sit(seat));
      setText(row.children[0] as HTMLElement, seat === this.game.my_seat() ? `${name} (you)` : name);
      setText(row.children[1] as HTMLElement, formatPoints(this.game.points(seat)));
    }
  }
}

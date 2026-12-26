import { version } from '../../package.json';
import { Closed, HEADER, Kind, type ToPlayer, type ToServer } from './protocol';

/**
 * The room server's address. On the live site there is none until it's online, and then
 * there are no invites either.
 */
const SERVER: string = import.meta.env.DEV ? `ws://${location.hostname}:8787` : (import.meta.env.VITE_ROOM_SERVER ?? '');
const KEY = 'room-key';
/** Longer after every failure. */
const RETRY_MS = [500, 1000, 2000, 4000];
/** While the others are on another version. */
const KNOCK_MS = 3000;

export const hasServer = SERVER !== '';

export type Trouble = 'full' | 'replaced' | 'unreachable';

interface Handlers {
  onMessage(message: Exclude<ToPlayer, { type: 'refused' }>): void;
  onPose(seat: number, values: Float32Array): void;
  onFire(bytes: Uint8Array): void;
  /** It keeps trying to come back, unless it calls `onTrouble`. */
  onLost(): void;
  /** The others have another version. It keeps trying, as they'll have ours sooner or later. */
  onOtherVersion(): void;
  onTrouble(trouble: Trouble): void;
}

/** The line to a room, which it calls again whenever it drops. */
export class Room {
  private socket?: WebSocket;
  private round = 0;
  private failures = 0;
  private hasBeenIn = false;
  private isOtherVersion = false;

  constructor(
    private readonly code: string,
    private readonly name: string,
    private readonly look: string | undefined,
    private readonly handlers: Handlers,
  ) {
    this.connect();
    // Otherwise it can take the server a while to notice that a tab was closed.
    window.addEventListener('pagehide', () => this.socket?.close());
  }

  sendPose(values: Float32Array<ArrayBuffer>) {
    this.sendBinary(Kind.Pose, new Uint8Array(values.buffer), false);
  }

  /** The server also saves the ones to keep, in case everybody leaves. */
  sendFire(bytes: Uint8Array<ArrayBuffer>, isToKeep: boolean) {
    this.sendBinary(Kind.Fire, bytes, isToKeep);
  }

  say(text: string) {
    this.send({ type: 'say', text });
  }

  askForRestart() {
    this.send({ type: 'restart', round: this.round });
  }

  private connect() {
    const socket = new WebSocket(`${SERVER}/${this.code}`);
    this.socket = socket;
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => this.send({ type: 'hello', version, key: tabKey(), name: this.name, look: this.look });
    socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      if (typeof data === 'string') this.hear(JSON.parse(data));
      else this.hearBinary(data);
    };
    socket.onclose = ({ code }) => this.onClose(code);
  }

  private hear(message: ToPlayer) {
    if (message.type === 'refused') {
      this.isOtherVersion = message.reason === 'version';
      if (message.reason === 'version') this.handlers.onOtherVersion();
      else this.handlers.onTrouble(message.reason);
      return;
    }
    if (message.type === 'welcome') {
      this.failures = 0;
      this.hasBeenIn = true;
      this.isOtherVersion = false;
    }
    if ('round' in message) this.round = message.round;
    this.handlers.onMessage(message);
  }

  private hearBinary(data: ArrayBuffer) {
    const [kind, seat, round] = new Uint8Array(data, 0, HEADER);
    // From before the last restart, so with beers that are back in the cooler.
    if (round !== this.round % 256) return;
    if (kind === Kind.Pose) this.handlers.onPose(seat, new Float32Array(data, HEADER));
    if (kind === Kind.Fire) this.handlers.onFire(new Uint8Array(data, HEADER));
  }

  private onClose(code: number) {
    if (code === Closed.Refused) {
      if (this.isOtherVersion) this.retry(KNOCK_MS);
      return;
    }
    if (code === Closed.Replaced) {
      this.handlers.onTrouble('replaced');
      return;
    }
    if (!this.hasBeenIn && this.failures >= RETRY_MS.length - 1) {
      this.handlers.onTrouble('unreachable');
      return;
    }
    this.handlers.onLost();
    this.retry(RETRY_MS[Math.min(this.failures++, RETRY_MS.length - 1)]);
  }

  private retry(delay: number) {
    setTimeout(() => {
      // No use while nobody is looking, as the server would only drop them again.
      if (!document.hidden) this.connect();
      else document.addEventListener('visibilitychange', () => this.connect(), { once: true });
    }, delay);
  }

  private send(message: ToServer) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private sendBinary(kind: number, body: Uint8Array<ArrayBuffer>, isToKeep: boolean) {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    const message = new Uint8Array(HEADER + body.length);
    message.set([kind, 0, this.round % 256, Number(isToKeep)]);
    message.set(body, HEADER);
    this.socket.send(message);
  }
}

/** Gets this tab its seat back after reloading the page. */
function tabKey() {
  let key = sessionStorage.getItem(KEY);
  if (!key) sessionStorage.setItem(KEY, (key = crypto.randomUUID()));
  return key;
}

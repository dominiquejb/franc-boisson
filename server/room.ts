import { DurableObject } from 'cloudflare:workers';
import {
  Closed, HEADER, isRoomCode, Kind, MAX_BINARY, MAX_LOOK, MAX_NAME, MAX_PLAYERS, MAX_TEXT, type Person, type ToPlayer, type ToServer,
} from '../src/net/protocol';

/*
 * The meeting place. It knows who's in a room, passes on what they say, and keeps the latest
 * campfire for whoever comes in later. It doesn't know the rules of the game.
 *
 * Each room is one Durable Object, so everything in it happens in one order for everybody.
 */

interface Env {
  ROOMS: DurableObjectNamespace;
}

const ORIGINS = /^(https:\/\/dominiquejb\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
/** Everyone says something at least every two seconds, unless their tab is hidden. */
const ASLEEP_MS = 12_000;
const CHECK_MS = 3000;
/** Empty rooms are forgotten after a week. */
const FORGET_MS = 7 * 24 * 3600 * 1000;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const code = new URL(request.url).pathname.slice(1);
    if (!isRoomCode(code)) return new Response('No such campfire', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSockets only', { status: 426 });
    if (!ORIGINS.test(request.headers.get('Origin') ?? '')) return new Response('Not from the game', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

export class Room extends DurableObject<Env> {
  private version = '';
  /** Who has each seat, even while they're away. */
  private keys: string[] = [];
  /** Goes up with every new game, so that late news from the one before is ignored. */
  private round = 0;
  private fire?: Uint8Array<ArrayBuffer>;
  private readonly heard = new Map<WebSocket, number>();
  private lastCheck = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<{ version: string; keys: string[]; round: number }>('room');
      if (saved) Object.assign(this, saved);
      this.fire = await ctx.storage.get<Uint8Array<ArrayBuffer>>('fire');
    });
  }

  async fetch(): Promise<Response> {
    const { 0: theirs, 1: ours } = new WebSocketPair();
    this.ctx.acceptWebSocket(ours);
    return new Response(null, { status: 101, webSocket: theirs });
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    this.heard.set(socket, Date.now());
    const person = personAt(socket);
    if (typeof message === 'string') {
      const said = parse(message);
      if (said?.type === 'hello' && !person) await this.welcome(socket, said);
      if (said?.type === 'say' && person) {
        this.tellOthers(socket, JSON.stringify({ type: 'said', seat: person.seat, text: said.text.slice(0, MAX_TEXT) } satisfies ToPlayer));
      }
      if (said?.type === 'restart' && person && said.round === this.round) await this.restart();
      return;
    }
    if (!person || message.byteLength < HEADER || message.byteLength > MAX_BINARY) return;
    const bytes = new Uint8Array(message);
    bytes[1] = person.seat;
    if (bytes[0] === Kind.Fire) {
      if (bytes[2] !== this.round % 256) return;
      this.fire = bytes;
      if (bytes[3]) await this.ctx.storage.put('fire', bytes);
    }
    this.tellOthers(socket, bytes);
    this.wakeOrDrop();
  }

  async webSocketClose(socket: WebSocket) {
    await this.drop(socket);
  }

  async webSocketError(socket: WebSocket) {
    await this.drop(socket);
  }

  async alarm() {
    if (this.present().length > 0) return;
    await this.ctx.storage.deleteAll();
    this.keys = [];
    this.fire = undefined;
  }

  private async welcome(socket: WebSocket, { version, key, name, look }: ToServer & { type: 'hello' }) {
    // The same tab coming back before its old connection was given up.
    const seatBefore = this.keys.indexOf(key);
    for (const other of this.present()) {
      if (personAt(other)?.seat === seatBefore) await this.drop(other, Closed.Replaced);
    }
    const present = this.present();
    if (version !== this.version) {
      if (present.length > 0) return refuse(socket, 'version');
      // A campfire from another version can't be read.
      this.version = version;
      this.keys = [];
      this.fire = undefined;
      await this.ctx.storage.delete('fire');
    }
    let seat = this.keys.indexOf(key);
    if (seat < 0 && this.keys.length < MAX_PLAYERS) seat = this.keys.length;
    if (seat < 0) {
      // Somebody who isn't here has to give up theirs.
      const taken = present.map((other) => personAt(other)!.seat);
      seat = this.keys.findIndex((_, i) => !taken.includes(i));
    }
    if (seat < 0) return refuse(socket, 'full');
    this.keys[seat] = key;
    await this.remember();
    await this.ctx.storage.deleteAlarm();

    const person: Person = { seat, name: name.trim().slice(0, MAX_NAME) || `Player ${seat + 1}`, look };
    socket.serializeAttachment(person);
    const people = this.present().map((other) => personAt(other)!);
    tell(socket, { type: 'welcome', seat, round: this.round, people, hasFire: this.fire !== undefined });
    if (this.fire) socket.send(this.fire);
    this.tellOthers(socket, JSON.stringify({ type: 'joined', person } satisfies ToPlayer));
  }

  private async restart() {
    this.round++;
    // The next player sends the new one right away.
    this.fire = undefined;
    await this.ctx.storage.delete('fire');
    await this.remember();
    const [seed] = crypto.getRandomValues(new Uint32Array(1));
    for (const socket of this.present()) tell(socket, { type: 'restart', round: this.round, seed });
  }

  private remember() {
    return this.ctx.storage.put('room', { version: this.version, keys: this.keys, round: this.round });
  }

  private present() {
    return this.ctx.getWebSockets().filter((socket) => personAt(socket));
  }

  private tellOthers(socket: WebSocket, message: string | Uint8Array<ArrayBuffer>) {
    for (const other of this.present()) {
      if (other !== socket) send(other, message);
    }
  }

  /** Someone whose laptop fell shut can't say goodbye. */
  private wakeOrDrop() {
    const now = Date.now();
    if (now - this.lastCheck < CHECK_MS) return;
    this.lastCheck = now;
    for (const socket of this.present()) {
      const last = this.heard.get(socket);
      if (last === undefined) this.heard.set(socket, now);
      else if (now - last > ASLEEP_MS) void this.drop(socket, Closed.Asleep);
    }
  }

  private async drop(socket: WebSocket, code = 1000) {
    const person = personAt(socket);
    this.heard.delete(socket);
    socket.serializeAttachment(null);
    try {
      socket.close(code);
    } catch {
      // Already closed.
    }
    if (!person) return;
    this.tellOthers(socket, JSON.stringify({ type: 'left', seat: person.seat } satisfies ToPlayer));
    if (this.present().length > 0) return;
    if (this.fire) await this.ctx.storage.put('fire', this.fire);
    await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
  }
}

const personAt = (socket: WebSocket) => socket.deserializeAttachment() as Person | null;

function send(socket: WebSocket, message: string | Uint8Array<ArrayBuffer>) {
  try {
    socket.send(message);
  } catch {
    // It's closing, and will be dropped for that.
  }
}

const tell = (socket: WebSocket, message: ToPlayer) => send(socket, JSON.stringify(message));

function refuse(socket: WebSocket, reason: 'version' | 'full') {
  tell(socket, { type: 'refused', reason });
  socket.close(Closed.Refused);
}

function parse(message: string): ToServer | undefined {
  if (message.length > 1000) return;
  try {
    const said = JSON.parse(message);
    if (said?.type === 'say' && typeof said.text === 'string') return said;
    if (said?.type === 'restart' && Number.isInteger(said.round)) return said;
    const isHello = said?.type === 'hello' && [said.version, said.key, said.name].every((text) => typeof text === 'string');
    const isLook = said?.look === undefined || (typeof said.look === 'string' && said.look.length <= MAX_LOOK);
    if (isHello && isLook && said.key.length >= 16) return said;
  } catch {
    // Not from the game.
  }
}

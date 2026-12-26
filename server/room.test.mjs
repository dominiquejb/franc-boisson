/* Checks the room server. Start it first with `npm run server`, then `npm run test:server`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

const SERVER = process.env.SERVER ?? 'ws://localhost:8787';
const Origin = 'http://localhost:5173';
let rooms = 0;
const newRoom = () => `test-room-${String((Date.now() + rooms++) % 10000).padStart(4, '0')}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Someone at the door, with everything they've heard so far. */
async function enter(room, name, { key = crypto.randomUUID(), version = '1', look } = {}) {
  const socket = new WebSocket(`${SERVER}/${room}`, { headers: { Origin } });
  socket.binaryType = 'arraybuffer';
  const heard = [];
  let code;
  socket.onmessage = ({ data }) => heard.push(typeof data === 'string' ? JSON.parse(data) : [...new Uint8Array(data)]);
  socket.onclose = (event) => (code = event.code);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const say = (message) => socket.send(typeof message === 'string' ? message : message instanceof Array ? new Uint8Array(message) : JSON.stringify(message));
  say({ type: 'hello', version, key, name, look });
  const next = async (accept) => {
    for (let i = 0; i < 100; i++) {
      const at = heard.findIndex(accept);
      if (at >= 0) return heard.splice(at, 1)[0];
      await wait(20);
    }
    assert.fail(`${name} only heard ${JSON.stringify(heard)}`);
  };
  return { key, heard, say, next, of: (type) => next((it) => it.type === type), close: () => socket.close(), get code() { return code; } };
}

test('people meet, talk and leave', async () => {
  const room = newRoom();
  const a = await enter(room, ' Ginette ');
  assert.deepEqual(await a.of('welcome'), { type: 'welcome', seat: 0, round: 0, people: [{ seat: 0, name: 'Ginette' }], hasFire: false });
  const b = await enter(room, '');
  const { seat, people } = await b.of('welcome');
  assert.deepEqual([seat, people.map(({ name }) => name).sort()], [1, ['Ginette', 'Player 2']]);
  assert.deepEqual((await a.of('joined')).person, { seat: 1, name: 'Player 2' });
  // Nobody can pretend to be someone else.
  b.say([1, 0, 0, 0, 42]);
  assert.deepEqual(await a.next(Array.isArray), [1, 1, 0, 0, 42]);
  b.close();
  assert.equal((await a.of('left')).seat, 1);
  a.close();
});

test('the campfire waits for latecomers, and for those who come back', async () => {
  const room = newRoom();
  const a = await enter(room, 'A');
  await a.of('welcome');
  a.say([2, 0, 0, 0, 7, 8]);
  await wait(50);
  const b = await enter(room, 'B');
  assert.deepEqual(await b.next(Array.isArray), [2, 0, 0, 0, 7, 8]);
  a.close();
  b.close();
  await wait(200);
  const again = await enter(room, 'B', { key: b.key });
  assert.equal((await again.of('welcome')).seat, 1);
  assert.deepEqual(await again.next(Array.isArray), [2, 0, 0, 0, 7, 8]);
  again.close();
});

test('a new game reaches everyone once, and late news from the old one nobody', async () => {
  const room = newRoom();
  const a = await enter(room, 'A');
  await a.of('welcome');
  const b = await enter(room, 'B');
  await b.of('welcome');
  // Both in a hurry.
  a.say({ type: 'restart', round: 0 });
  b.say({ type: 'restart', round: 0 });
  const [one, two] = [await a.of('restart'), await b.of('restart')];
  assert.deepEqual(one, two);
  assert.equal(one.round, 1);
  a.say([2, 0, 0, 0, 1]);
  a.say([2, 0, 1, 0, 2]);
  assert.deepEqual(await b.next(Array.isArray), [2, 0, 1, 0, 2]);
  await wait(100);
  assert.deepEqual([a, b].map(({ heard }) => heard.filter((it) => it.type === 'restart' || Array.isArray(it))), [[], []]);
  a.close();
  b.close();
});

test('the same tab replaces itself', async () => {
  const room = newRoom();
  const a = await enter(room, 'A');
  await a.of('welcome');
  const twin = await enter(room, 'A', { key: a.key });
  const { seat, people } = await twin.of('welcome');
  assert.deepEqual([seat, people.length], [0, 1]);
  await wait(100);
  assert.equal(a.code, 4000);
  twin.close();
});

test('a room has six seats and one version', async () => {
  const room = newRoom();
  const people = [];
  for (let i = 0; i < 6; i++) {
    people.push(await enter(room, `P${i}`));
    assert.equal((await people[i].of('welcome')).seat, i);
  }
  assert.equal((await (await enter(room, 'Late')).of('refused')).reason, 'full');
  assert.equal((await (await enter(room, 'Old', { version: '0' })).of('refused')).reason, 'version');
  people[2].close();
  await people[0].of('left');
  const late = await enter(room, 'Late');
  assert.equal((await late.of('welcome')).seat, 2);
  for (const person of [...people, late]) person.close();
  await wait(200);
  // Once it's empty, a newer version may take over, without the old fire.
  const fresh = await enter(room, 'New', { version: '2' });
  assert.equal((await fresh.of('welcome')).seat, 0);
  fresh.close();
});

test('friends hear about the look you made', async () => {
  const room = newRoom();
  const a = await enter(room, 'A', { look: 'hat=cap&nose=2' });
  assert.equal((await a.of('welcome')).people[0].look, 'hat=cap&nose=2');
  const b = await enter(room, 'B');
  const { people } = await b.of('welcome');
  assert.equal(people.find(({ name }) => name === 'A').look, 'hat=cap&nose=2');
  assert.equal((await a.of('joined')).person.look, undefined);
  // A novel isn't a look.
  const c = await enter(room, 'C', { look: 'x'.repeat(301) });
  await wait(300);
  assert.deepEqual(c.heard, []);
  for (const person of [a, b, c]) person.close();
});

test('what you say reaches the others, and nobody who comes later', async () => {
  const room = newRoom();
  const a = await enter(room, 'A');
  const { seat } = await a.of('welcome');
  const b = await enter(room, 'B');
  await b.of('welcome');
  a.say({ type: 'say', text: 'Tabarnouche' });
  assert.deepEqual(await b.of('said'), { type: 'said', seat, text: 'Tabarnouche' });
  a.say({ type: 'say', text: 'x'.repeat(500) });
  assert.equal((await b.of('said')).text.length, 120);
  a.say({ type: 'say', text: 5 });
  const c = await enter(room, 'C');
  await c.of('welcome');
  await wait(200);
  for (const person of [a, b, c]) assert.ok(!person.heard.some(({ type }) => type === 'said'));
  for (const person of [a, b, c]) person.close();
});

test('nonsense is ignored', async () => {
  const room = newRoom();
  const a = await enter(room, 'A');
  await a.of('welcome');
  const b = await enter(room, 'B');
  await b.of('welcome');
  b.say('{');
  b.say('null');
  b.say({ type: 'restart', round: 'x' });
  b.say([1]);
  b.say(Array.from({ length: 9000 }, () => 1));
  b.say([1, 0, 0, 0, 5]);
  assert.deepEqual(await a.next(Array.isArray), [1, 1, 0, 0, 5]);
  a.close();
  b.close();
  await assert.rejects(enter('not a room', 'C'));
});

test('someone who goes quiet is dropped', async () => {
  const room = newRoom();
  const a = await enter(room, 'A');
  await a.of('welcome');
  const b = await enter(room, 'B');
  await b.of('welcome');
  for (let i = 0; i < 17; i++) {
    a.say([1, 0, 0, 0]);
    await wait(1000);
  }
  assert.equal((await a.of('left')).seat, 1);
  assert.equal(b.code, 4001);
  a.close();
});

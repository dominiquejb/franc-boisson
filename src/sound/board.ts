import { DISTANT_CARS } from '../distant-cars';
import { CARS, carVolume, PASSING } from './cars';
import { ANIMALS } from './nature';
import forest from './nature/forest.mp3';
import { makeSound, SOUND_NAMES } from './recipes';
import { Speaker } from './speaker';

/* For judging the sounds one by one, at /sounds.html on the dev server. Not published. */

let context: AudioContext | undefined;
let playing: AudioBufferSourceNode | undefined;
let speaker: Speaker | undefined;

function addButton(board: string, name: string, onClick: () => void) {
  const button = document.createElement('button');
  button.textContent = name;
  button.addEventListener('click', onClick);
  document.querySelector(board)!.append(button);
}

function playDry(sound: AudioBuffer) {
  context ??= new AudioContext();
  playing?.stop();
  playing = new AudioBufferSourceNode(context, { buffer: sound });
  playing.connect(context.destination);
  playing.start();
}

for (const name of SOUND_NAMES) {
  if (name === 'clearing' || name === 'valley') continue; // The echoes themselves.
  let next = 0;
  const label = name.replace(/([A-Z])/g, ' $1').toLowerCase();
  addButton('#made', label, () => {
    const takes = makeSound(name);
    playDry(takes[next++ % takes.length]);
  });
}

const load = async (url: string) => {
  context ??= new AudioContext();
  return context.decodeAudioData(await (await fetch(url)).arrayBuffer());
};
addButton('#recorded', 'Charlevoix night', async () => playDry(await load(forest)));
for (const { name, calls, distance, volume } of ANIMALS) {
  let next = 0;
  addButton('#recorded', name, async () => playDry(await load(calls[next++ % calls.length])));
  let nextFar = 0;
  addButton('#far', `${name}, far away`, async () => {
    speaker ??= new Speaker(makeSound('clearing')[0], makeSound('valley')[0]);
    speaker.setVolume(0.64);
    const call = await speaker.load(calls[nextFar++ % calls.length]);
    speaker.playFar(call, { direction: Math.random() * Math.PI * 2, distance, volume });
  });
}

for (const { name, drive } of CARS) {
  addButton('#cars', name, async () => playDry(await load(drive)));
  for (const [where, distance] of [['nearer', DISTANT_CARS.distance[0]], ['further', DISTANT_CARS.distance[1]]] as const) {
    addButton('#cars', `${name}, ${where}`, async () => {
      speaker ??= new Speaker(makeSound('clearing')[0], makeSound('valley')[0]);
      speaker.setVolume(0.64);
      const passing = Math.random() < 0.5 ? -PASSING.most : PASSING.most;
      speaker.playFar(await speaker.load(drive), { direction: Math.random() * Math.PI * 2, distance, passing, volume: carVolume(distance) });
    });
  }
}

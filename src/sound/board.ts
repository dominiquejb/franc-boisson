import { ANIMALS, FOREST } from './nature';
import { makeSounds } from './recipes';
import { Speaker } from './speaker';

/* For judging the sounds one by one, at /sounds.html on the dev server. Not published. */

const made = makeSounds();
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

for (const [name, takes] of Object.entries(made)) {
  if (name === 'clearing' || name === 'valley') continue; // The echoes themselves.
  let next = 0;
  const label = name.replace(/([A-Z])/g, ' $1').toLowerCase();
  addButton('#made', label, () => playDry(takes[next++ % takes.length]));
}

const load = async (url: string) => {
  context ??= new AudioContext();
  return context.decodeAudioData(await (await fetch(url)).arrayBuffer());
};
addButton('#recorded', 'forest', async () => playDry(await load(FOREST.url)));
for (const { name, calls, distance, volume } of ANIMALS) {
  let next = 0;
  addButton('#recorded', name, async () => playDry(await load(calls[next++ % calls.length])));
  let nextFar = 0;
  addButton('#far', `${name}, far away`, async () => {
    speaker ??= new Speaker(made.clearing[0], made.valley[0]);
    speaker.setVolume(0.64);
    const call = await speaker.load(calls[nextFar++ % calls.length]);
    speaker.playFar(call, { direction: Math.random() * Math.PI * 2, distance, volume });
  });
}

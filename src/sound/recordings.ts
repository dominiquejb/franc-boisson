import { RATE, type SoundName } from './recipes';

/*
 * Real recordings, in recordings/<name>-<take>.mp3. To add a take, drop in a file.
 * Those named after a generated sound replace it. Sources are in SOUNDS.md.
 */

export type RecordedName = SoundName | 'walking' | 'running' | 'night';
export type Takes = Partial<Record<RecordedName, AudioBuffer[]>>;

/** Loops have half a second more on both sides, which hides the seam. */
const LOOP_MARGIN = 0.5;
export const loopOf = (sound: AudioBuffer) => [LOOP_MARGIN, sound.duration - LOOP_MARGIN] as const;

const files = import.meta.glob<string>('./recordings/*.mp3', { eager: true, query: '?url', import: 'default' });

/** Doesn't need a click first, so this can happen while the start menu is up. */
export async function loadRecordings() {
  const reader = new OfflineAudioContext(1, 1, RATE);
  const takes: Takes = {};
  await Promise.all(
    Object.entries(files).map(async ([path, url]) => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        const sound = await reader.decodeAudioData(await response.arrayBuffer());
        const name = path.split('/').pop()!.replace(/-\d+\.mp3$/, '') as RecordedName;
        (takes[name] ??= []).push(sound);
      } catch (error) {
        console.error(error);
      }
    }),
  );
  return takes;
}

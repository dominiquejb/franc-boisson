import * as THREE from 'three/webgpu';

/** How much of every sound comes back off the trees and the cabin. */
const ECHO = 0.16;
/** Beyond this many at once, new sounds are skipped. Nobody can tell in that din. */
const MAX_VOICES = 56;

export interface PlayOptions {
  /** Where it comes from. Left out, it's in the player's own ears. */
  at?: THREE.Vector3;
  volume?: number;
  /** Speed and pitch together. 1 is as made. */
  rate?: number;
  /** Seconds from now. */
  delay?: number;
  /** Left to right, from -1 to 1. Only without `at`. */
  pan?: number;
}

export interface FarOptions {
  /** Compass direction it comes from, in radians. */
  direction: number;
  /** From 0, across the clearing, to 1, the other side of the valley. */
  distance: number;
  volume?: number;
  rate?: number;
  /** Seconds from now. */
  delay?: number;
  /**
   * For something that drives by: how far around us it gets while it plays, in radians. It
   * comes closer until halfway, then leaves.
   */
  passing?: number;
}

/** How much higher something sounds on its way here, and lower on its way out. */
const DOPPLER = 0.025;
/** What's under this doesn't make it over the hills, and only makes small speakers rattle. */
const FAR_BASS = 110;

/** Far enough that walking around the camp doesn't change the direction. */
const HORIZON = 200;

/** Moves in metres and turns in radians too small to hear, and the least time between updates. */
const MOVED = 0.02;
const TURNED = 0.01;
const LISTEN_SECONDS = 0.03;
/** Changes to a loop's volume or speed too small to hear. */
const AUDIBLE = 0.01;

/** Plays sounds around the player. Browsers only allow it after a click or key press. */
export class Speaker {
  private readonly context: AudioContext;
  private readonly master: GainNode;
  private readonly echo: GainNode;
  private readonly hills: ConvolverNode;
  private readonly forward = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private readonly heardFrom = new THREE.Vector3(Infinity);
  private readonly heardTurn = new THREE.Quaternion();
  private heardAt = 0;
  private voices = 0;
  private paused = false;

  /** Each is the echo of a clap: right here, and out in the hills. */
  constructor(room: AudioBuffer, valley: AudioBuffer) {
    // The echo only works at its own rate, and sound cards differ.
    this.context = new AudioContext({ latencyHint: 'interactive', sampleRate: room.sampleRate });
    this.master = new GainNode(this.context, { gain: 0 });
    this.echo = new GainNode(this.context, { gain: ECHO });
    // Evens out a pile of sounds at once, such as a collapse.
    const limiter = new DynamicsCompressorNode(this.context, {
      threshold: -14, knee: 12, ratio: 8, attack: 0.003, release: 0.2,
    });
    const trees = new ConvolverNode(this.context, { buffer: room });
    this.echo.connect(trees).connect(this.master);
    this.hills = new ConvolverNode(this.context, { buffer: valley });
    this.hills.connect(this.master);
    this.master.connect(limiter).connect(this.context.destination);
  }

  /** From 0 to 1. Eases there, so it never clicks. */
  setVolume(volume: number) {
    this.master.gain.setTargetAtTime(volume, this.context.currentTime, 0.06);
  }

  /** Stops all sound where it is, or carries on. */
  setPaused(paused: boolean) {
    this.paused = paused;
    void (paused ? this.context.suspend() : this.context.resume());
  }

  /** Puts the player's ears where the camera is. */
  listenFrom(camera: THREE.Camera) {
    const { listener } = this.context;
    const { x, y, z } = this.position.setFromMatrixPosition(camera.matrixWorld);
    // Each change below waits for the audio thread, which adds up over many frames.
    const { currentTime } = this.context;
    const isStill =
      this.position.distanceTo(this.heardFrom) < MOVED && camera.quaternion.angleTo(this.heardTurn) < TURNED;
    if (isStill || currentTime - this.heardAt < LISTEN_SECONDS) return;
    this.heardFrom.copy(this.position);
    this.heardTurn.copy(camera.quaternion);
    this.heardAt = currentTime;
    camera.getWorldDirection(this.forward);
    this.up.setFromMatrixColumn(camera.matrixWorld, 1);
    const { forward: f, up: u } = this;
    // Some browsers only have the older way.
    if (!listener.positionX) {
      listener.setPosition(x, y, z);
      listener.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
      return;
    }
    listener.positionX.value = x;
    listener.positionY.value = y;
    listener.positionZ.value = z;
    listener.forwardX.value = f.x;
    listener.forwardY.value = f.y;
    listener.forwardZ.value = f.z;
    listener.upX.value = u.x;
    listener.upY.value = u.y;
    listener.upZ.value = u.z;
  }

  /** Returns whether it's going to be heard. */
  play(sound: AudioBuffer, { at, volume = 1, rate = 1, delay = 0, pan = 0 }: PlayOptions = {}) {
    if (this.voices >= MAX_VOICES || this.paused) return false;
    this.voices++;
    const source = new AudioBufferSourceNode(this.context, { buffer: sound, playbackRate: rate });
    const gain = new GainNode(this.context, { gain: volume });
    const place = at ? this.panner(at) : new StereoPannerNode(this.context, { pan });
    source.connect(gain).connect(place).connect(this.master);
    place.connect(this.echo);
    source.onended = () => {
      this.voices--;
      place.disconnect();
    };
    source.start(this.context.currentTime + delay);
    return true;
  }

  /**
   * Plays something as if it were far away. Distance takes the high pitches first, then
   * most of the direct sound, until there's little left but the hills echoing it. Returns
   * a way to stop it.
   */
  playFar(sound: AudioBuffer, { direction, distance, volume = 1, rate = 1, delay = 0, passing = 0 }: FarOptions) {
    if (this.paused) return;
    const { context } = this;
    const source = new AudioBufferSourceNode(context, { buffer: sound, playbackRate: rate });
    const muffle = 3200 * (1 - distance) ** 1.5 + 450;
    const air = new BiquadFilterNode(context, { type: 'lowpass', frequency: muffle, Q: 0.3 });
    const wind = new GainNode(context, { gain: volume });
    // The wind carries it closer and away again.
    const start = context.currentTime + delay;
    const seconds = sound.duration / rate;
    wind.gain.setValueAtTime(passing ? 0 : volume, start);
    for (let t = 0.6; t < seconds; t += 0.6) {
      const closeness = passing ? Math.sin((Math.PI * t) / seconds) ** 0.7 : 1;
      wind.gain.linearRampToValueAtTime(volume * closeness * (1 - 0.55 * distance * Math.random()), start + t);
    }
    if (passing) {
      wind.gain.linearRampToValueAtTime(0, start + seconds);
      air.frequency.setValueAtTime(muffle * 0.5, start);
      air.frequency.linearRampToValueAtTime(muffle, start + seconds * 0.5);
      air.frequency.linearRampToValueAtTime(muffle * 0.5, start + seconds);
      source.playbackRate.setValueAtTime(rate * (1 + DOPPLER), start);
      source.playbackRate.setValueAtTime(rate * (1 + DOPPLER), start + seconds * 0.35);
      source.playbackRate.linearRampToValueAtTime(rate * (1 - DOPPLER), start + seconds * 0.65);
      source.connect(new BiquadFilterNode(context, { type: 'highpass', frequency: FAR_BASS })).connect(air).connect(wind);
    } else {
      source.connect(air).connect(wind);
    }

    const direct = new GainNode(context, { gain: 0.6 - 0.42 * distance });
    this.horizon(direct, direction - passing / 2, direction + passing / 2, start, seconds);
    wind.connect(direct);
    const reverb = new GainNode(context, { gain: 0.05 + 0.16 * distance });
    wind.connect(reverb).connect(this.hills);
    // Clear echoes off two hillsides, which aren't where the sound is.
    for (const [delay, side] of [[0.55, 1.1], [1.05, -1.7]]) {
      const late = new DelayNode(context, { maxDelayTime: 3, delayTime: delay * (0.7 + distance) });
      const dull = new BiquadFilterNode(context, { type: 'lowpass', frequency: muffle * 0.6, Q: 0.3 });
      const faint = new GainNode(context, { gain: (0.22 * distance) / (1 + delay) });
      wind.connect(late).connect(dull).connect(faint);
      this.horizon(faint, direction + side);
    }
    source.start(start);
    return () => source.stop();
  }

  /** Reads a sound file. */
  async load(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return this.context.decodeAudioData(await response.arrayBuffer());
  }

  /** Plays over and over, from one place or all around. */
  loop(sound: AudioBuffer, at?: THREE.Vector3, [loopStart, loopEnd]: readonly [number, number] = [0, 0]) {
    const source = new AudioBufferSourceNode(this.context, { buffer: sound, loop: true, loopStart, loopEnd });
    const gain = new GainNode(this.context, { gain: 0 });
    source.connect(gain);
    (at ? gain.connect(this.panner(at)) : gain).connect(this.master);
    source.start(0, loopStart);
    let [lastVolume, lastRate] = [0, 1];
    return {
      set: (volume: number, rate: number) => {
        if (Math.abs(volume - lastVolume) < AUDIBLE && Math.abs(rate - lastRate) < AUDIBLE) return;
        [lastVolume, lastRate] = [volume, rate];
        gain.gain.setTargetAtTime(volume, this.context.currentTime, 0.15);
        source.playbackRate.setTargetAtTime(rate, this.context.currentTime, 0.15);
      },
    };
  }

  /**
   * Has something heard from far off in a direction. How loud is up to the caller.
   * Hoots are too low to place by ear, so half of it goes through a plainer kind of
   * panning, which exaggerates left and right. It can move on to another direction.
   */
  private horizon(from: AudioNode, direction: number, to = direction, start = 0, seconds = 0) {
    for (const panningModel of ['HRTF', 'equalpower'] as const) {
      const place = new PannerNode(this.context, {
        panningModel,
        rolloffFactor: 0,
        positionX: Math.sin(direction) * HORIZON,
        positionY: HORIZON * 0.05,
        positionZ: -Math.cos(direction) * HORIZON,
      });
      if (to !== direction) {
        place.positionX.setValueAtTime(Math.sin(direction) * HORIZON, start);
        place.positionX.linearRampToValueAtTime(Math.sin(to) * HORIZON, start + seconds);
        place.positionZ.setValueAtTime(-Math.cos(direction) * HORIZON, start);
        place.positionZ.linearRampToValueAtTime(-Math.cos(to) * HORIZON, start + seconds);
      }
      from.connect(place).connect(this.master);
    }
  }

  private panner({ x, y, z }: THREE.Vector3) {
    return new PannerNode(this.context, {
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: 1.5,
      rolloffFactor: 1,
      positionX: x,
      positionY: y,
      positionZ: z,
    });
  }
}

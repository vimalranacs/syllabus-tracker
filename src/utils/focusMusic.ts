/**
 * Focus-music engine — generative ambience built with the Web Audio API.
 *
 * No audio files, no streaming, no copyright risk, no new dependencies.
 * Sound is synthesized in the browser: soft pad chords, rain and gentle
 * piano-like tones. The AudioContext is created lazily on the first user
 * press of Play (browser autoplay rules), and everything is stopped cleanly
 * when playback ends.
 */

export type FocusTrackId = 'deep' | 'rain' | 'piano';

export interface FocusTrack {
  id: FocusTrackId;
  name: string;
  description: string;
}

export const FOCUS_TRACKS: FocusTrack[] = [
  { id: 'deep', name: 'Deep Focus', description: 'Slow pad chords for long study sessions' },
  { id: 'rain', name: 'Rain', description: 'Soft rainfall — calm background for reading' },
  { id: 'piano', name: 'Gentle Piano', description: 'Sparse, quiet notes that stay out of the way' },
];

interface EngineState {
  ctx: AudioContext | null;
  master: GainNode | null;
  /** Persistent feedback-delay input, created once with the context. */
  delayIn: GainNode | null;
  nodes: AudioNode[];
  timers: ReturnType<typeof setInterval>[];
  track: FocusTrackId | null;
}

const state: EngineState = { ctx: null, master: null, delayIn: null, nodes: [], timers: [], track: null };

function ensureContext(): AudioContext {
  if (!state.ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    state.ctx = new AC();
    state.master = state.ctx.createGain();
    state.master.gain.value = 0;
    state.master.connect(state.ctx.destination);

    // Gentle feedback delay — the "space" that makes pads feel soothing
    // rather than droney. Created once; per-track nodes send into it.
    const delayIn = state.ctx.createGain();
    delayIn.gain.value = 1;
    const delay = state.ctx.createDelay(2);
    delay.delayTime.value = 0.42;
    const feedback = state.ctx.createGain();
    feedback.gain.value = 0.34;
    const wet = state.ctx.createGain();
    wet.gain.value = 0.16;
    delayIn.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(state.master);
    state.delayIn = delayIn;
  }
  return state.ctx;
}

function trackNode(node: AudioNode): AudioNode {
  state.nodes.push(node);
  return node;
}

function fadeMaster(to: number, seconds = 0.8): void {
  if (!state.ctx || !state.master) return;
  const t = state.ctx.currentTime;
  state.master.gain.cancelScheduledValues(t);
  state.master.gain.setValueAtTime(state.master.gain.value, t);
  state.master.gain.linearRampToValueAtTime(to, t + seconds);
}

export function stopFocusMusic(): void {
  for (const timer of state.timers) clearInterval(timer);
  state.timers = [];
  if (state.ctx && state.master) {
    fadeMaster(0, 0.4);
    const nodes = state.nodes;
    const ctx = state.ctx;
    window.setTimeout(() => {
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          /* already stopped */
        }
      }
      void ctx;
    }, 450);
  }
  state.nodes = [];
  state.track = null;
}

/**
 * Slow 9th-chord pad progression: Cmaj9 – Am9 – Fmaj9 – G(add9) (Hz).
 * Added 9ths and wide voicings sound warm and open instead of organ-like.
 */
const PAD_CHORDS: number[][] = [
  [130.81, 196.0, 246.94, 293.66, 329.63],
  [110.0, 164.81, 220.0, 246.94, 261.63],
  [87.31, 130.81, 174.61, 196.0, 220.0],
  [98.0, 146.83, 196.0, 220.0, 246.94],
];

function schedulePadChord(ctx: AudioContext, startAt: number, chord: number[]): void {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.4;
  filter.connect(state.master!);
  trackNode(filter);

  // Very slow attack/release and a quiet level — felt more than heard.
  const chordGain = ctx.createGain();
  chordGain.gain.setValueAtTime(0, startAt);
  chordGain.gain.linearRampToValueAtTime(0.032, startAt + 3);
  chordGain.gain.setValueAtTime(0.032, startAt + 7.5);
  chordGain.gain.linearRampToValueAtTime(0, startAt + 12);
  chordGain.connect(filter);
  trackNode(chordGain);

  // Soft echo send for spaciousness.
  if (state.delayIn) {
    const send = ctx.createGain();
    send.gain.value = 0.5;
    chordGain.connect(send);
    send.connect(state.delayIn);
    trackNode(send);
  }

  for (const freq of chord) {
    for (const detune of [-4, 4]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(chordGain);
      trackNode(osc);
      osc.start(startAt);
      osc.stop(startAt + 12.5);
    }
  }
}

function startDeepPad(ctx: AudioContext): void {
  let step = 0;
  const playNext = () => {
    schedulePadChord(ctx, ctx.currentTime + 0.05, PAD_CHORDS[step % PAD_CHORDS.length]);
    step += 1;
  };
  playNext();
  // Chords overlap by design (12s envelope, new chord every 8s) — slow
  // enough that changes are barely noticed, which keeps it soothing.
  state.timers.push(setInterval(playNext, 8000));
}

function startRain(ctx: AudioContext): void {
  const duration = 3;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    // Pink-ish noise (simple one-pole approximation) — softer than white noise.
    const white = Math.random() * 2 - 1;
    last = last * 0.94 + white * 0.06;
    data[i] = last * 3.2;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 750;

  const gain = ctx.createGain();
  gain.gain.value = 0.5;

  // Slow swell so the rain feels like weather, not a loop.
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.12;
  lfo.connect(lfoGain);
  lfoGain.connect(gain.gain);
  trackNode(lfo);
  lfo.start();

  source.connect(lowpass);
  lowpass.connect(gain);
  gain.connect(state.master!);
  trackNode(source);
  trackNode(lowpass);
  trackNode(gain);
  source.start();
}

const PIANO_NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

function playPianoNote(ctx: AudioContext, at: number, freq: number): void {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.16, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.6);
  gain.connect(state.master!);
  trackNode(gain);

  const partials: Array<[number, number]> = [
    [1, 1],
    [2, 0.35],
    [3, 0.12],
  ];
  for (const [mult, level] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * mult;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(gain);
    trackNode(osc);
    trackNode(g);
    osc.start(at);
    osc.stop(at + 2.8);
  }
}

function startPiano(ctx: AudioContext): void {
  const tick = () => {
    const note = PIANO_NOTES[Math.floor(Math.random() * PIANO_NOTES.length)];
    playPianoNote(ctx, ctx.currentTime + 0.05, note);
    // Occasionally add a soft harmony a third below.
    if (Math.random() < 0.3) {
      const lower = PIANO_NOTES[Math.max(0, PIANO_NOTES.indexOf(note) - 2)];
      playPianoNote(ctx, ctx.currentTime + 0.35, lower);
    }
  };
  tick();
  state.timers.push(setInterval(tick, 3000));
}

/**
 * Start (or switch to) a track. Call from a user gesture (Play click).
 * `volume` is 0..1 (UI slider is 0..100, converted by the caller).
 */
export async function playFocusTrack(track: FocusTrackId, volume01: number): Promise<void> {
  const ctx = ensureContext();
  if (ctx.state === 'suspended') await ctx.resume();

  stopFocusMusic();
  state.track = track;

  if (!state.master) return;
  state.master.gain.cancelScheduledValues(ctx.currentTime);
  state.master.gain.setValueAtTime(0, ctx.currentTime);
  state.master.gain.linearRampToValueAtTime(Math.max(0.02, Math.min(1, volume01)) * 0.9, ctx.currentTime + 1.2);

  if (track === 'deep') startDeepPad(ctx);
  else if (track === 'rain') startRain(ctx);
  else startPiano(ctx);
}

export function setFocusVolume(volume01: number): void {
  if (!state.ctx || !state.master) return;
  fadeMaster(Math.max(0.02, Math.min(1, volume01)) * 0.9, 0.25);
}

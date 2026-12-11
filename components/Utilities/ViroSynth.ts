import { StreamingAudioManager } from "./StreamingAudioManager";

export type ViroSynthWaveform = "sine" | "square" | "triangle" | "sawtooth" | "noise";

export type ViroSynthTone = {
  /** Hz at the start. For "noise", the cutoff of its low-pass filter. */
  frequency: number;
  /** Hz at the end, for a slide. Defaults to `frequency`. */
  toFrequency?: number;
  /** Seconds, at most 2. */
  duration: number;
  /** 0 to 1. Default 0.5. */
  volume?: number;
  /** Default "sine". */
  waveform?: ViroSynthWaveform;
  /** Seconds to fade in. Default 0.005. */
  attack?: number;
  /** Seconds to fade out at the end. Default a third of the duration, at most 0.08. */
  release?: number;
  /** Seconds after the call to start, for a sequence of tones, at most 5. Default 0. */
  delay?: number;
};

export type ViroSynthPreset = "tap" | "pop" | "success" | "error" | "whoosh";

export const VIRO_SYNTH_PRESETS: Record<ViroSynthPreset, ViroSynthTone[]> = {
  tap: [{ frequency: 1400, duration: 0.035, volume: 0.06, waveform: "triangle", release: 0.025 }],
  pop: [{ frequency: 320, toFrequency: 960, duration: 0.08, volume: 0.15, release: 0.05 }],
  success: [
    { frequency: 660, duration: 0.09, volume: 0.1, waveform: "triangle" },
    { frequency: 880, duration: 0.09, volume: 0.1, waveform: "triangle", delay: 0.09 },
    { frequency: 1320, duration: 0.18, volume: 0.1, waveform: "triangle", delay: 0.18 },
  ],
  error: [
    { frequency: 220, toFrequency: 200, duration: 0.12, volume: 0.09, waveform: "square" },
    { frequency: 175, toFrequency: 150, duration: 0.22, volume: 0.09, waveform: "square", delay: 0.15 },
  ],
  whoosh: [{ frequency: 400, toFrequency: 4000, duration: 0.35, volume: 0.12, waveform: "noise", attack: 0.12, release: 0.2 }],
};

export const SYNTH_SAMPLE_RATE = 22050;
const PLAYER_ID = "viro-synth";
// Audio kept queued in the native player ahead of the clock. Android's stream player
// drops whatever does not fit in its buffer (about 200 ms at this rate), so a long
// sound goes out in pieces; this also bounds how late a sound that overlaps another
// can start, since it is mixed in after what is already queued.
const LEAD_MS = 120;
const TICK_MS = 25;

/** The samples of one tone at `rate`, mono float32 in -1..1. */
export function renderTone(tone: ViroSynthTone, rate: number = SYNTH_SAMPLE_RATE): Float32Array {
  const duration = Math.min(Math.max(tone.duration, 0), 2);
  const n = Math.round(duration * rate);
  const out = new Float32Array(n);
  if (n === 0) return out;
  const volume = Math.min(Math.max(tone.volume ?? 0.5, 0), 1);
  const wave = tone.waveform ?? "sine";
  const f0 = tone.frequency;
  const f1 = tone.toFrequency ?? f0;
  const attack = Math.max(1, Math.round((tone.attack ?? 0.005) * rate));
  const release = Math.max(1, Math.round((tone.release ?? Math.min(duration / 3, 0.08)) * rate));
  let phase = 0;
  let lowpass = 0;
  let seed = 1;
  for (let i = 0; i < n; i++) {
    const f = f0 + (f1 - f0) * (i / n);
    let s: number;
    if (wave === "noise") {
      // A fixed-seed generator, so the same tone renders the same samples.
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = seed / 2147483648 - 1;
      const a = 1 - Math.exp((-2 * Math.PI * f) / rate);
      lowpass += a * (white - lowpass);
      s = lowpass * 2;
    } else {
      phase = (phase + f / rate) % 1;
      if (wave === "sine") s = Math.sin(2 * Math.PI * phase);
      else if (wave === "square") s = phase < 0.5 ? 1 : -1;
      else if (wave === "sawtooth") s = 2 * phase - 1;
      else s = 1 - 4 * Math.abs(phase - 0.5);
    }
    const env = Math.min(1, i / attack, (n - 1 - i) / release);
    out[i] = Math.max(-1, Math.min(1, s * env * volume));
  }
  return out;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Little-endian float32 bytes as base64, the format StreamingAudioManager.pushSamples takes. */
export function samplesToBase64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    out += B64[a >> 2]! + B64[((a & 3) << 4) | (b >> 4)]!;
    out += i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)]! : "=";
    out += i + 2 < bytes.length ? B64[c & 63]! : "=";
  }
  return out;
}

let started = false;
let pending = new Float32Array(0);
// Clock time (ms) at which the audio already handed to the native player ends.
let queuedUntil = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

function start(): void {
  if (started) return;
  started = true;
  StreamingAudioManager.create(PLAYER_ID);
  StreamingAudioManager.beginStreaming(PLAYER_ID, SYNTH_SAMPLE_RATE, 1);
  StreamingAudioManager.play(PLAYER_ID);
}

function flush(): void {
  timer = null;
  const now = Date.now();
  const from = Math.max(queuedUntil, now);
  const room = Math.floor(((now + LEAD_MS - from) / 1000) * SYNTH_SAMPLE_RATE);
  const count = Math.min(pending.length, Math.max(room, 0));
  if (count > 0) {
    StreamingAudioManager.pushSamples(PLAYER_ID, samplesToBase64(pending.slice(0, count)));
    pending = pending.slice(count);
    queuedUntil = from + (count / SYNTH_SAMPLE_RATE) * 1000;
  }
  if (pending.length > 0) timer = setTimeout(flush, TICK_MS);
}

/**
 * Plays sounds made in code, with no audio file: a preset ("tap", "pop", "success",
 * "error", "whoosh") or tones. Sounds that overlap are mixed. They are not positioned
 * in the scene; use ViroSpatialSound with a file for that.
 */
export const ViroSynth = {
  play(sound: ViroSynthPreset | ViroSynthTone | ViroSynthTone[]): void {
    const tones = typeof sound === "string" ? VIRO_SYNTH_PRESETS[sound] : Array.isArray(sound) ? sound : [sound];
    if (!tones) return;
    start();
    const now = Date.now();
    // pending[0] plays when the queued audio ends, or now if that is past.
    const pendingStart = Math.max(queuedUntil, now);
    for (const tone of tones) {
      const samples = renderTone(tone);
      const delay = Math.min(Math.max(tone.delay ?? 0, 0), 5);
      const at = Math.max(0, Math.round(((now + delay * 1000 - pendingStart) / 1000) * SYNTH_SAMPLE_RATE));
      if (at + samples.length > pending.length) {
        const grown = new Float32Array(at + samples.length);
        grown.set(pending);
        pending = grown;
      }
      for (let i = 0; i < samples.length; i++) pending[at + i] = Math.max(-1, Math.min(1, pending[at + i]! + samples[i]!));
    }
    if (timer) clearTimeout(timer);
    flush();
  },
  /** 0 to 1, for every synth sound. */
  setVolume(volume: number): void {
    start();
    StreamingAudioManager.setVolume(PLAYER_ID, Math.min(Math.max(volume, 0), 1));
  },
  setMuted(muted: boolean): void {
    start();
    StreamingAudioManager.setMuted(PLAYER_ID, muted);
  },
};

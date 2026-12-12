/**
 * ViroSynth: sounds made in code, played through StreamingAudioManager. Tested here:
 * the samples a tone renders to, the base64 the native module reads, and how much
 * reaches the native player at once (Android drops what does not fit its buffer).
 */
const mockNative = {
  create: jest.fn(),
  beginStreaming: jest.fn(),
  play: jest.fn(),
  pause: jest.fn(),
  setVolume: jest.fn(),
  setMuted: jest.fn(),
  pushSamples: jest.fn(),
  destroy: jest.fn(),
};

jest.mock("react-native", () => ({
  NativeModules: { VRTStreamingAudioModule: mockNative },
}));

type SynthModule = typeof import("../components/Utilities/ViroSynth");

function load(): SynthModule {
  let mod: SynthModule;
  jest.isolateModules(() => {
    mod = require("../components/Utilities/ViroSynth");
  });
  return mod!;
}

function decode(b64: string): Float32Array {
  return new Float32Array(new Uint8Array(Buffer.from(b64, "base64")).buffer);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(1_000_000);
  Object.values(mockNative).forEach((f) => f.mockReset());
});

afterEach(() => jest.useRealTimers());

describe("renderTone", () => {
  const { renderTone } = load();

  it("renders duration x rate samples that fade in from and out to silence", () => {
    const s = renderTone({ frequency: 440, duration: 0.1, volume: 1 }, 1000);
    expect(s.length).toBe(100);
    expect(Math.abs(s[0]!)).toBe(0);
    expect(Math.abs(s[99]!)).toBe(0);
    expect(Math.max(...Array.from(s).map(Math.abs))).toBeLessThanOrEqual(1);
  });

  it("keeps every waveform inside the volume", () => {
    for (const waveform of ["sine", "square", "triangle", "sawtooth", "noise"] as const) {
      // 8000 Hz is a noise cutoff high enough for the filter to pass nearly all of the input.
      for (const frequency of [500, 8000]) {
        const s = renderTone({ frequency, duration: 0.05, volume: 0.3, waveform });
        expect(Math.max(...Array.from(s).map(Math.abs))).toBeLessThanOrEqual(0.3 + 1e-6);
      }
    }
  });

  it("caps a tone at 2 s", () => {
    expect(renderTone({ frequency: 440, duration: 10 }, 100).length).toBe(200);
  });
});

describe("samplesToBase64", () => {
  it("encodes little-endian float32 that decodes back to the same samples", () => {
    const { samplesToBase64 } = load();
    for (const n of [1, 2, 3, 7]) {
      const s = new Float32Array(n).map((_, i) => i / 10 - 0.3);
      expect(Array.from(decode(samplesToBase64(s)))).toEqual(Array.from(s));
    }
  });
});

describe("ViroSynth.play", () => {
  it("starts one player at the synth's rate, mono, on first use only", () => {
    const { ViroSynth, SYNTH_SAMPLE_RATE } = load();
    ViroSynth.play("tap");
    ViroSynth.play("tap");
    expect(mockNative.create).toHaveBeenCalledTimes(1);
    expect(mockNative.beginStreaming).toHaveBeenCalledWith("viro-synth", SYNTH_SAMPLE_RATE, 1);
    expect(mockNative.play).toHaveBeenCalledTimes(1);
  });

  it("pushes a long sound in pieces of at most the lead, and all of it in the end", () => {
    const { ViroSynth, SYNTH_SAMPLE_RATE } = load();
    ViroSynth.play({ frequency: 440, duration: 0.5 });
    const first = decode(mockNative.pushSamples.mock.calls[0][1]);
    expect(first.length).toBeLessThanOrEqual(Math.ceil(0.12 * SYNTH_SAMPLE_RATE));
    for (let i = 0; i < 40; i++) jest.advanceTimersByTime(25);
    const total = mockNative.pushSamples.mock.calls.reduce((n, c) => n + decode(c[1]).length, 0);
    expect(total).toBe(Math.round(0.5 * SYNTH_SAMPLE_RATE));
  });

  it("mixes a sound that starts while another is queued instead of appending it", () => {
    const { ViroSynth, SYNTH_SAMPLE_RATE } = load();
    ViroSynth.play({ frequency: 440, duration: 0.3 });
    ViroSynth.play({ frequency: 660, duration: 0.3 });
    for (let i = 0; i < 40; i++) jest.advanceTimersByTime(25);
    const total = mockNative.pushSamples.mock.calls.reduce((n, c) => n + decode(c[1]).length, 0);
    // Both 0.3 s sounds fit in 0.3 s plus the lead already queued when the second came.
    expect(total).toBeLessThanOrEqual(Math.round(0.42 * SYNTH_SAMPLE_RATE));
  });

  it("keeps the gaps between a sound's tones when audio is already queued", () => {
    const { ViroSynth, SYNTH_SAMPLE_RATE } = load();
    ViroSynth.play({ frequency: 440, duration: 0.05 });
    ViroSynth.play([
      { frequency: 440, duration: 0.02, volume: 1 },
      { frequency: 440, duration: 0.02, volume: 1, delay: 0.04 },
    ]);
    for (let i = 0; i < 40; i++) jest.advanceTimersByTime(25);
    const parts = mockNative.pushSamples.mock.calls.map((c) => Array.from(decode(c[1])));
    const stream = ([] as number[]).concat(...parts);
    // The second sound starts where the first ends, at 0.05 s, and is silent from 0.02 to 0.04 s.
    const gap = stream.slice(Math.round(0.075 * SYNTH_SAMPLE_RATE), Math.round(0.085 * SYNTH_SAMPLE_RATE));
    expect(gap.length).toBeGreaterThan(0);
    expect(Math.max(...gap.map(Math.abs))).toBe(0);
    expect(stream.length).toBe(Math.round(0.11 * SYNTH_SAMPLE_RATE));
  });

  it("plays a preset's tones at their delays", () => {
    const { ViroSynth, VIRO_SYNTH_PRESETS, SYNTH_SAMPLE_RATE } = load();
    ViroSynth.play("success");
    for (let i = 0; i < 40; i++) jest.advanceTimersByTime(25);
    const total = mockNative.pushSamples.mock.calls.reduce((n, c) => n + decode(c[1]).length, 0);
    const last = VIRO_SYNTH_PRESETS.success[2]!;
    expect(total).toBe(Math.round((last.delay! + last.duration) * SYNTH_SAMPLE_RATE));
  });

  it("holds a tone's delay to 5 s", () => {
    const { ViroSynth, SYNTH_SAMPLE_RATE } = load();
    ViroSynth.play({ frequency: 440, duration: 0.1, delay: 600 });
    for (let i = 0; i < 400; i++) jest.advanceTimersByTime(25);
    const total = mockNative.pushSamples.mock.calls.reduce((n, c) => n + decode(c[1]).length, 0);
    expect(total).toBe(Math.round(5.1 * SYNTH_SAMPLE_RATE));
  });
});

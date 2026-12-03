/**
 * ViroSound.playOneShot and ViroSpatialSound.playOneShot (workaround ID
 * `viroreact-quest-spatial-one-shots`): a preloaded clip played once with no
 * component mounted for it. What is tested here is the JavaScript half: what reaches
 * the native module, and that the call resolves a boolean and never rejects, so an
 * app can fire it and forget it.
 */
const mockPlayOneShot = jest.fn();
let mockSoundModule: any;

jest.mock("react-native", () => ({
  get NativeModules() {
    return { VRTSoundModule: mockSoundModule };
  },
}));

function load() {
  let playSoundOneShot: typeof import("../components/Utilities/ViroSoundOneShot").playSoundOneShot;
  jest.isolateModules(() => {
    playSoundOneShot = require("../components/Utilities/ViroSoundOneShot").playSoundOneShot;
  });
  return playSoundOneShot!;
}

beforeEach(() => {
  mockPlayOneShot.mockReset();
  mockSoundModule = { playOneShot: mockPlayOneShot };
});

describe("playSoundOneShot", () => {
  it("hands a positioned clip and its options to the native module", async () => {
    mockPlayOneShot.mockResolvedValue(true);
    const play = load();
    const options = { volume: 0.5, rolloffModel: "linear" as const, minDistance: 1, maxDistance: 8 };

    await expect(play("pop", [1, 2, -3], options)).resolves.toBe(true);

    expect(mockPlayOneShot).toHaveBeenCalledWith("pop", [1, 2, -3], options);
  });

  it("plays head-locked with no position, and with no options", async () => {
    mockPlayOneShot.mockResolvedValue(true);
    const play = load();

    await expect(play("chirp", null)).resolves.toBe(true);

    expect(mockPlayOneShot).toHaveBeenCalledWith("chirp", null, {});
  });

  it("resolves false when the clip was not played", async () => {
    mockPlayOneShot.mockResolvedValue(false);
    await expect(load()("unknown", [0, 0, 0])).resolves.toBe(false);
  });

  it("never rejects", async () => {
    mockPlayOneShot.mockRejectedValue(new Error("native failure"));
    const play = load();
    await expect(play("pop", [0, 0, 0])).resolves.toBe(false);

    mockPlayOneShot.mockImplementation(() => {
      throw new Error("thrown synchronously");
    });
    await expect(play("pop", [0, 0, 0])).resolves.toBe(false);
  });

  it("resolves false, with one warning, where the platform has no one-shot path", async () => {
    mockSoundModule = { preloadSounds: jest.fn() };
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const play = load();

    await expect(play("pop", [0, 0, 0])).resolves.toBe(false);
    await expect(play("pop", [0, 0, 0])).resolves.toBe(false);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).not.toMatch(/Android/);
    warn.mockRestore();
  });

  it("does not warn where the native module plays it", async () => {
    mockPlayOneShot.mockResolvedValue(true);
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    await expect(load()("pop", null, { volume: 0.2 })).resolves.toBe(true);

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

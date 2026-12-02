/**
 * exitVRScene() reports what it did (workaround ID `viroreact-quest-exit-vr-scene`).
 *
 * It used to return nothing, and the native side returned without a word when it
 * found no VRActivity, so an app could not tell a headset view that had closed from
 * one that had not. What is tested here is the JavaScript half: the result the native
 * module gives is passed on, the route asked for reaches it, the call never rejects,
 * and a native build from before the result existed is still asked to exit.
 */
const mockExit = jest.fn();
const mockExitWithResult = jest.fn();
let mockLauncher: any;

jest.mock("react-native", () => ({
  get NativeModules() {
    return { VRLauncher: mockLauncher };
  },
  DeviceEventEmitter: { addListener: () => ({ remove: () => {} }) },
}));

function load() {
  let loaded: {
    exitVRScene: typeof import("../components/Utilities/VRModuleOpenXR").exitVRScene;
    bridge: typeof import("../components/Utilities/VRQuestNavigatorBridge").VRQuestNavigatorBridge;
  };
  jest.isolateModules(() => {
    loaded = {
      exitVRScene: require("../components/Utilities/VRModuleOpenXR").exitVRScene,
      bridge: require("../components/Utilities/VRQuestNavigatorBridge").VRQuestNavigatorBridge,
    };
  });
  return loaded!;
}

beforeEach(() => {
  mockExit.mockReset();
  mockExitWithResult.mockReset();
  mockLauncher = { exitVRScene: mockExit, exitVRSceneWithResult: mockExitWithResult };
});

describe("exitVRScene", () => {
  it("resolves with what the native module did, through Home by default", async () => {
    mockExitWithResult.mockResolvedValue({ finished: 1, panel: "home" });
    const { exitVRScene, bridge } = load();
    bridge.setVRActive(true);

    await expect(exitVRScene()).resolves.toEqual({ finished: 1, panel: "home" });

    expect(mockExitWithResult).toHaveBeenCalledWith("home");
    expect(mockExit).not.toHaveBeenCalled();
    expect(bridge.isVRActive()).toBe(false);
  });

  it("asks for the direct route when told to", async () => {
    mockExitWithResult.mockResolvedValue({ finished: 1, panel: "started" });
    const { exitVRScene } = load();

    await expect(exitVRScene({ panel: "direct" })).resolves.toEqual({
      finished: 1,
      panel: "started",
    });

    expect(mockExitWithResult).toHaveBeenCalledWith("direct");
  });

  it("reports a headset view that was not found, so the app can act on it", async () => {
    mockExitWithResult.mockResolvedValue({ finished: 0, panel: "none" });
    const { exitVRScene } = load();

    await expect(exitVRScene()).resolves.toEqual({ finished: 0, panel: "none" });
  });

  it("never rejects", async () => {
    mockExitWithResult.mockRejectedValue(new Error("native failure"));
    const { exitVRScene } = load();

    await expect(exitVRScene()).resolves.toEqual({ finished: 0, panel: "unknown" });
  });

  it("still exits on a native build from before the result existed", async () => {
    mockLauncher = { exitVRScene: mockExit };
    const { exitVRScene } = load();

    await expect(exitVRScene()).resolves.toEqual({ finished: 0, panel: "unknown" });

    expect(mockExit).toHaveBeenCalledTimes(1);
  });

  it("is a no-op off Quest", async () => {
    mockLauncher = undefined;
    const { exitVRScene } = load();

    await expect(exitVRScene()).resolves.toEqual({ finished: 0, panel: "unknown" });
  });
});

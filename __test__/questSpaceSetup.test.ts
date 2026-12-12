/**
 * `requestSpaceSetup()` on Meta Quest reaches native, and never rejects.
 *
 * Quest planes come only from the room model Space Setup makes, so a wearer
 * with no room got no planes and the app could only send them to Settings.
 * `requestSpaceSetup()` asks Horizon OS to run Space Setup
 * (`XR_FB_scene_capture`) from the headset view. A unit test cannot open an
 * OpenXR session; what is tested here is that every navigator a scene can be
 * handed carries the name, that the Quest ones forward to VRModuleOpenXR with
 * the right view tag, and that every path resolves one of the four results
 * instead of throwing or rejecting.
 */
import * as fs from "fs";
import * as path from "path";

const VIEW_TAG = 42;

const mockModule = {
  requestSpaceSetup: jest.fn(),
};
let mockNativeModules: Record<string, unknown> = {};

jest.mock("react-native", () => ({
  get NativeModules() {
    return mockNativeModules;
  },
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })), currentState: "active" },
  DeviceEventEmitter: { addListener: jest.fn(() => ({ remove: jest.fn() })) },
  PermissionsAndroid: { requestMultiple: jest.fn(() => Promise.resolve({})) },
  Platform: { OS: "android", select: (o: any) => o.android ?? o.default, constants: {} },
  StyleSheet: { create: (s: any) => s, absoluteFill: {} },
  findNodeHandle: jest.fn(() => VIEW_TAG),
  requireNativeComponent: jest.fn(() => "VRTNative"),
  View: "View",
  Text: "Text",
}));
// See questCapture.test.ts: the XR navigator's render function is called
// directly, with the hooks it uses stood in for.
let mockCapturedHandle: any;
jest.mock("react", () => ({
  ...jest.requireActual("react"),
  useRef: (v?: any) => ({ current: v ?? null }),
  useEffect: () => {},
  useImperativeHandle: (_ref: any, factory: () => any) => {
    mockCapturedHandle = factory();
  },
}));
jest.mock("../components/Utilities/ViroPlatform", () => ({
  isQuest: true,
  isVisionOS: false,
  isWeb: false,
}));

const SCENE = { scene: () => null as any };

/** Loads a fresh copy of the modules against the NativeModules given. */
function load(nativeModules: Record<string, unknown>) {
  mockNativeModules = nativeModules;
  let loaded: {
    requestSpaceSetup: typeof import("../components/Utilities/VRModuleOpenXR").requestSpaceSetup;
    spaceSetup: typeof import("../components/Utilities/ViroSpaceSetup");
    ViroVRSceneNavigator: typeof import("../components/ViroVRSceneNavigator").ViroVRSceneNavigator;
    ViroSceneNavigator: typeof import("../components/ViroSceneNavigator").ViroSceneNavigator;
    ViroXRSceneNavigator: any;
    VRQuestNavigatorBridge: typeof import("../components/Utilities/VRQuestNavigatorBridge").VRQuestNavigatorBridge;
  };
  jest.isolateModules(() => {
    loaded = {
      requestSpaceSetup: require("../components/Utilities/VRModuleOpenXR").requestSpaceSetup,
      spaceSetup: require("../components/Utilities/ViroSpaceSetup"),
      ViroVRSceneNavigator: require("../components/ViroVRSceneNavigator").ViroVRSceneNavigator,
      ViroSceneNavigator: require("../components/ViroSceneNavigator").ViroSceneNavigator,
      ViroXRSceneNavigator: require("../components/ViroXRSceneNavigator").ViroXRSceneNavigator,
      VRQuestNavigatorBridge: require("../components/Utilities/VRQuestNavigatorBridge")
        .VRQuestNavigatorBridge,
    };
  });
  return loaded!;
}

let warn: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockModule.requestSpaceSetup.mockResolvedValue({ status: "completed" });
  warn = jest.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

describe("requestSpaceSetup(viewTag)", () => {
  it("forwards to VRModuleOpenXR with the view tag and resolves what native answered", async () => {
    const { requestSpaceSetup } = load({ VRModuleOpenXR: mockModule });
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "completed" });
    expect(mockModule.requestSpaceSetup).toHaveBeenCalledWith(VIEW_TAG);
  });

  it("passes failed with its XrResult, and busy, through", async () => {
    const { requestSpaceSetup } = load({ VRModuleOpenXR: mockModule });
    mockModule.requestSpaceSetup.mockResolvedValueOnce({ status: "failed", code: -2 });
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "failed", code: -2 });
    mockModule.requestSpaceSetup.mockResolvedValueOnce({ status: "busy" });
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "busy" });
  });

  it("answers the session ending with XR_ERROR_SESSION_LOST as failed", async () => {
    const { requestSpaceSetup, spaceSetup } = load({ VRModuleOpenXR: mockModule });
    mockModule.requestSpaceSetup.mockResolvedValueOnce({
      status: "failed",
      code: spaceSetup.XR_ERROR_SESSION_LOST,
    });
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "failed", code: -17 });
  });

  it("is unsupported before the VR scene has published its tag, without calling native", async () => {
    const { requestSpaceSetup } = load({ VRModuleOpenXR: mockModule });
    await expect(requestSpaceSetup(null)).resolves.toEqual({ status: "unsupported" });
    expect(mockModule.requestSpaceSetup).not.toHaveBeenCalled();
  });

  it("is unsupported, with one warning, where there is no VRModuleOpenXR", async () => {
    const { requestSpaceSetup } = load({});
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "unsupported" });
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "unsupported" });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("does not reject when native rejects, throws or answers something unknown", async () => {
    const { requestSpaceSetup } = load({ VRModuleOpenXR: mockModule });
    mockModule.requestSpaceSetup.mockRejectedValueOnce(new Error("boom"));
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "unsupported" });
    mockModule.requestSpaceSetup.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "unsupported" });
    mockModule.requestSpaceSetup.mockResolvedValueOnce(undefined);
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "unsupported" });
    mockModule.requestSpaceSetup.mockResolvedValueOnce({ status: "failed" });
    await expect(requestSpaceSetup(VIEW_TAG)).resolves.toEqual({ status: "failed", code: 0 });
  });
});

describe("the VR scene navigator a Quest scene is handed", () => {
  it("asks with its own view tag", async () => {
    const { ViroVRSceneNavigator } = load({ VRModuleOpenXR: mockModule });
    const nav = new ViroVRSceneNavigator({ initialScene: SCENE } as any).sceneNavigator as any;
    await expect(nav.requestSpaceSetup()).resolves.toEqual({ status: "completed" });
    expect(mockModule.requestSpaceSetup).toHaveBeenCalledWith(VIEW_TAG);
  });

  it("is unsupported off Quest (Cardboard on Android)", async () => {
    const { ViroVRSceneNavigator } = load({});
    const nav = new ViroVRSceneNavigator({ initialScene: SCENE } as any).sceneNavigator as any;
    await expect(nav.requestSpaceSetup()).resolves.toEqual({ status: "unsupported" });
  });
});

describe("the Quest branch of ViroXRSceneNavigator's ref", () => {
  function questHandle() {
    const loaded = load({ VRModuleOpenXR: mockModule });
    mockCapturedHandle = undefined;
    loaded.ViroXRSceneNavigator.render({ initialScene: SCENE }, null);
    return { handle: mockCapturedHandle, bridge: loaded.VRQuestNavigatorBridge };
  }

  it("forwards with the VR scene's published tag, on both names", async () => {
    const { handle, bridge } = questHandle();
    bridge.setViewTag(VIEW_TAG);
    for (const nav of [handle.sceneNavigator, handle.arSceneNavigator]) {
      await expect(nav.requestSpaceSetup()).resolves.toEqual({ status: "completed" });
    }
    expect(mockModule.requestSpaceSetup).toHaveBeenCalledTimes(2);
    expect(mockModule.requestSpaceSetup).toHaveBeenCalledWith(VIEW_TAG);
    bridge.setViewTag(null);
  });

  it("resolves unsupported, rather than throwing, before the VR scene has mounted", async () => {
    const { handle, bridge } = questHandle();
    bridge.setViewTag(null);
    await expect(handle.sceneNavigator.requestSpaceSetup()).resolves.toEqual({
      status: "unsupported",
    });
    expect(mockModule.requestSpaceSetup).not.toHaveBeenCalled();
  });
});

describe("navigators that cannot ask", () => {
  it("the generic ViroSceneNavigator (visionOS, iOS VR) resolves unsupported", async () => {
    const { ViroSceneNavigator } = load({ VRModuleOpenXR: mockModule });
    const nav = new ViroSceneNavigator({ initialScene: SCENE } as any).sceneNavigator as any;
    await expect(nav.requestSpaceSetup()).resolves.toEqual({ status: "unsupported" });
    expect(mockModule.requestSpaceSetup).not.toHaveBeenCalled();
  });

  it("every other navigator carries the name, read off the source", () => {
    // The AR navigator (phones) and the web navigators pull in native views and
    // the web renderer, so they are checked by what they hand their scenes.
    const root = path.resolve(__dirname, "..", "components");
    const files = [
      ["AR", "ViroARSceneNavigator.tsx"],
      ["AR", "ViroARSceneNavigator.web.tsx"],
      ["ViroSceneNavigator.web.tsx"],
      ["Viro3DSceneNavigator.web.tsx"],
      ["Viro3DSceneNavigator.tsx"],
    ];
    for (const parts of files) {
      const source = fs.readFileSync(path.join(root, ...parts), "utf-8");
      expect(source).toMatch(/requestSpaceSetup: unsupportedSpaceSetup,/);
    }
    const ar = fs.readFileSync(path.join(root, "AR", "ViroARSceneNavigator.tsx"), "utf-8");
    // Both objects: `arSceneNavigator` and `sceneNavigator`.
    expect(ar.match(/requestSpaceSetup: unsupportedSpaceSetup,/g)).toHaveLength(2);
  });
});

describe("the native method behind it", () => {
  const module = fs.readFileSync(
    path.resolve(
      __dirname,
      "..",
      "android",
      "viro_bridge",
      "src",
      "main",
      "java",
      "com",
      "viromedia",
      "bridge",
      "module",
      "VRModuleOpenXR.java"
    ),
    "utf-8"
  );

  it("declares the @ReactMethod JS calls on VRModuleOpenXR", () => {
    expect(module).toMatch(
      /@ReactMethod\s+public void requestSpaceSetup\(final int sceneNavTag, final Promise promise\)/
    );
  });

  it("asks only an OpenXR view on the Quest navigator, and maps the four statuses", () => {
    expect(module).toContain("((ViroViewOpenXR) viroView).requestSpaceSetup(");
    for (const status of ["completed", "failed", "busy", "unsupported"]) {
      expect(module).toContain(`r.putString("status", "${status}")`);
    }
    expect(module).toContain('r.putInt("code", xrResult)');
  });
});

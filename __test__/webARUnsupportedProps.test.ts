/** Which ViroARSceneNavigator props the web warns about, and that switched-off ones stay quiet. */
import { warnUnsupportedARProps } from "../components/Web/viroARUnsupportedProps";
import { resetUnsupportedWarnings } from "../components/Utilities/ViroUnsupported";

let warn: jest.SpyInstance;
const warned = () => warn.mock.calls.map((c) => String(c[0]).split(" is not supported")[0]);

beforeEach(() => {
  resetUnsupportedWarnings();
  warn = jest.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

it("warns once for each feature asked for, not for the props that tune it", () => {
  const props = {
    occlusionMode: "depthBased",
    depthEnabled: true,
    depthCaptureEnabled: true,
    depthDebugEnabled: true,
    worldMeshEnabled: true,
    worldMeshConfig: {},
    semanticDebugEnabled: true,
    semanticConfidenceThreshold: 0.5,
    preferMonocularDepth: true,
    monocularDepthScale: 0.9,
    monocularDepthTargetFPS: 3,
    numberOfTrackedImages: 2,
    frontCameraEnabled: true,
    multisamplingEnabled: true,
  };
  warnUnsupportedARProps(props);
  warnUnsupportedARProps(props);
  expect(warned()).toEqual([
    '[Viro] ViroARSceneNavigator occlusionMode="depthBased"',
    "[Viro] ViroARSceneNavigator depthEnabled",
    "[Viro] ViroARSceneNavigator depthCaptureEnabled",
    "[Viro] ViroARSceneNavigator depthDebugEnabled",
    "[Viro] ViroARSceneNavigator worldMeshEnabled",
    "[Viro] ViroARSceneNavigator semanticDebugEnabled",
    "[Viro] ViroARSceneNavigator numberOfTrackedImages={2}",
    "[Viro] ViroARSceneNavigator frontCameraEnabled",
  ]);
});

it("says nothing for features left off", () => {
  warnUnsupportedARProps({});
  warnUnsupportedARProps({
    occlusionMode: "disabled",
    depthEnabled: false,
    worldMeshEnabled: false,
    numberOfTrackedImages: 0,
    frontCameraEnabled: false,
    multisamplingEnabled: false,
  });
  expect(warn).not.toHaveBeenCalled();
});

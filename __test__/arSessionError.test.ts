/**
 * Copyright © 2026 ReactVision
 *
 * onARSessionError: the native navigator's event reaches the prop as its payload, and a
 * navigator without the prop ignores it.
 */
jest.mock("react-native", () => ({
  NativeModules: {},
  Platform: { OS: "android", constants: {}, select: (o: any) => o.android ?? o.default },
  StyleSheet: { create: (s: any) => s },
  findNodeHandle: () => 42,
  requireNativeComponent: () => "VRTARSceneNavigator",
  Text: "Text",
  View: "View",
}));

function navigatorWith(props: Record<string, unknown>) {
  let Navigator: any;
  jest.isolateModules(() => {
    Navigator = require("../components/AR/ViroARSceneNavigator").ViroARSceneNavigator;
  });
  return new Navigator({ initialScene: { scene: () => null }, ...props });
}

describe("onARSessionError", () => {
  it("hands the native event's payload to the prop", () => {
    const onARSessionError = jest.fn();
    const nav = navigatorWith({ onARSessionError });
    const payload = { error: "ARCORE_NOT_INSTALLED", message: "install failed" };
    nav._onARSessionError({ nativeEvent: payload });
    expect(onARSessionError).toHaveBeenCalledWith(payload);
  });

  it("is ignored without the prop", () => {
    const nav = navigatorWith({});
    expect(() =>
      nav._onARSessionError({ nativeEvent: { error: "CAMERA_PERMISSIONS_NOT_GRANTED", message: "" } }),
    ).not.toThrow();
  });
});

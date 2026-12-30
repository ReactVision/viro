/**
 * Copyright © 2026 ReactVision. MIT License.
 *
 * onBodyTracking: what the native event carries reaches the app, and Android, which has no
 * body tracking, answers as an iPhone that cannot track bodies.
 */
jest.mock("react-native", () => ({
  NativeModules: {},
  Platform: {
    OS: "ios",
    select: (o: any) => o.ios ?? o.default,
    constants: { reactNativeVersion: { major: 0, minor: 86, patch: 1, prerelease: null } },
  },
  StyleSheet: { create: (s: any) => s, absoluteFill: {} },
  requireNativeComponent: (name: string) => name,
  findNodeHandle: () => null,
  processColor: (c: any) => c,
  View: "View",
  Text: "Text",
}));

import { Platform } from "react-native";
import { ViroARSceneNavigator } from "../components/AR/ViroARSceneNavigator";

const scene = () => null;
const body = {
  id: "a",
  tracked: true,
  scale: 1,
  joints: { hips: { position: [0, 1, -2], rotation: [0, 0, 0, 1] } },
};

// Driven without a renderer: `props` as the element gives them.
function create(props: Record<string, unknown>) {
  const nav: any = new ViroARSceneNavigator({ initialScene: { scene }, ...props } as any);
  nav.context = true; // no usage ping
  return nav;
}

afterEach(() => {
  (Platform as any).OS = "ios";
  jest.restoreAllMocks();
});

test("iOS: the bodies of the native event reach the app, and mounting reports nothing", () => {
  const seen = jest.fn();
  const nav = create({ bodyTrackingEnabled: true, onBodyTracking: seen });
  nav.componentDidMount();
  expect(seen).not.toHaveBeenCalled();
  nav._onBodyTracking({ nativeEvent: { target: 3, supported: true, bodies: [body] } });
  expect(seen).toHaveBeenCalledTimes(1);
  expect(seen).toHaveBeenCalledWith({ supported: true, bodies: [body] });
});

test("Android: told once that bodies cannot be tracked, also when turned on later", () => {
  (Platform as any).OS = "android";
  jest.spyOn(console, "warn").mockImplementation(() => {});
  const seen = jest.fn();
  const nav = create({ onBodyTracking: seen });
  nav.componentDidMount();
  expect(seen).not.toHaveBeenCalled();
  const before = nav.props;
  nav.props = { ...before, bodyTrackingEnabled: true };
  nav.componentDidUpdate(before);
  nav.componentDidUpdate(nav.props);
  expect(seen).toHaveBeenCalledTimes(1);
  expect(seen).toHaveBeenCalledWith({ supported: false, bodies: [] });
});

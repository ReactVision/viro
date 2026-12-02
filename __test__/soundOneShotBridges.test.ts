/**
 * ViroSound.playOneShot and ViroSpatialSound.playOneShot reach a native method named
 * playOneShot on VRTSoundModule, called with (name, position, options) and answered
 * through a promise. Android and iOS each declare it; a mismatch in name or in the
 * number of arguments is a runtime error on a device, not a build error, so the
 * declarations are read and compared here. On iOS the module plays through the driver
 * the scene records, and visionOS, which has no sound module, must not reference it.
 *
 * Copyright © 2026 ReactVision. All rights reserved.
 */
import * as fs from "fs";
import * as path from "path";

const root = path.join(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("VRTSoundModule.playOneShot", () => {
  it("takes name, position and options and a promise on Android", () => {
    const java = read(
      "android/viro_bridge/src/main/java/com/viromedia/bridge/module/SoundModule.java"
    );
    const m = java.match(/@ReactMethod\s+public void playOneShot\(([^)]*)\)/);
    expect(m).not.toBeNull();
    const params = m![1]!.split(",").map((p) => p.trim().split(/\s+/)[0]);
    expect(params).toEqual(["String", "ReadableArray", "ReadableMap", "Promise"]);
  });

  it("takes name, position and options and a promise on iOS", () => {
    const mm = read("ios/ViroReact/Modules/VRTSoundModule.mm");
    const m = mm.match(/RCT_EXPORT_METHOD\(playOneShot:([^{]*)\)\s*\{/);
    expect(m).not.toBeNull();
    const labels = [...("playOneShot:" + m![1]!).matchAll(/(\w+):\(/g)].map((l) => l[1]);
    expect(labels).toEqual(["playOneShot", "position", "options", "resolver", "rejecter"]);
    expect(mm).toMatch(/playSoundOneShot\(/);
  });

  it("is given the scene's driver on iOS, and not referenced on visionOS", () => {
    const scene = read("ios/ViroReact/Views/VRTScene.mm");
    const call = scene.indexOf("[VRTSoundModule setActiveDriver:driver]");
    expect(call).toBeGreaterThan(-1);
    const before = scene.slice(0, call);
    expect(before.lastIndexOf("#if !TARGET_OS_VISION")).toBeGreaterThan(before.lastIndexOf("#endif"));
    const include = scene.indexOf('#import "VRTSoundModule.h"');
    const beforeInclude = scene.slice(0, include);
    expect(beforeInclude.lastIndexOf("#if !TARGET_OS_VISION")).toBeGreaterThan(
      beforeInclude.lastIndexOf("#endif")
    );
  });

  it("stays out of the visionOS build", () => {
    expect(read("ios/ViroReact.podspec")).toContain("'ViroReact/Modules/VRTSoundModule.mm'");
  });
});

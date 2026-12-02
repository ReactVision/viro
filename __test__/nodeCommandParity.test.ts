/**
 * The ViroGameLoopUtils commands are declared in three places: the names
 * ViroGameLoopUtils.ts dispatches, the map VRTNodeManager gives React Native on
 * Android (with its constants in ViroCommands.java), and the methods
 * ViroViewManager.mm exports on iOS and visionOS. A name on one side only is a
 * runtime error on the other ("a command a manager does not declare"), and it
 * shows on a device, not in a build. So the three are read here and compared.
 *
 * Copyright © 2026 ReactVision. All rights reserved.
 */
import * as fs from "fs";
import * as path from "path";

jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
  UIManager: { dispatchViewManagerCommand: jest.fn() },
  findNodeHandle: jest.fn(),
}));

import { VIRO_NODE_COMMANDS } from "../components/ViroGameLoopUtils";

const root = path.join(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const bridge = "android/viro_bridge/src/main/java/com/viromedia/bridge";

const sorted = (names: Iterable<string>) => [...names].sort();

/** The String constants of ViroCommands.java, by constant name. */
function androidConstants(): Record<string, string> {
  const java = read(`${bridge}/utility/ViroCommands.java`);
  const constants: Record<string, string> = {};
  for (const m of java.matchAll(/static final String (\w+)\s*=\s*"([^"]+)"/g)) {
    constants[m[1]!] = m[2]!;
  }
  return constants;
}

/** The body of a Java method in VRTNodeManager, from its name to the next method's javadoc or annotation. */
function nodeManagerMethod(signature: string): string {
  const java = read(`${bridge}/component/node/VRTNodeManager.java`);
  const start = java.indexOf(signature);
  expect(start).toBeGreaterThan(-1);
  const rest = java.slice(start + signature.length);
  const end = rest.search(/\n    (@Override|\/\*\*|private |public )/);
  return rest.slice(0, end < 0 ? undefined : end);
}

/** Command name -> the ViroCommands constants used for it, as VRTNodeManager.getCommandsMap pairs them. */
function androidCommandsMap(): { name: string; nameConstant: string; indexConstant: string }[] {
  const constants = androidConstants();
  const body = nodeManagerMethod("getCommandsMap()");
  const entries = [...body.matchAll(/ViroCommands\.(\w+_NAME),\s*ViroCommands\.(\w+_INDEX)/g)];
  return entries.map((m) => {
    expect(constants[m[1]!]).toBeDefined();
    return { name: constants[m[1]!]!, nameConstant: m[1]!, indexConstant: m[2]! };
  });
}

/** Exported method name -> how many parameters follow the react tag, from ViroViewManager.mm. */
function iosCommands(): Record<string, number> {
  const mm = read("ios/ViroReact/ViroViewManager.mm");
  const section = mm.slice(mm.indexOf("#pragma mark - Reconciler-free commands"));
  const commands: Record<string, number> = {};
  for (const m of section.matchAll(/RCT_EXPORT_METHOD\((\w+):\(nonnull NSNumber \*\)reactTag([^{]*)\)\s*\{/g)) {
    commands[m[1]!] = (m[2]!.match(/\w+:\(/g) ?? []).length;
  }
  return commands;
}

describe("ViroGameLoopUtils command names", () => {
  const js = sorted(Object.values(VIRO_NODE_COMMANDS));

  it("covers the transform and animation commands", () => {
    expect(js).toEqual(
      ["playAnimation", "setPosition", "setRotationEuler", "setScale", "stopAnimation"]
    );
  });

  it("match the commands VRTNodeManager declares on Android", () => {
    expect(sorted(androidCommandsMap().map((c) => c.name))).toEqual(js);
  });

  it("match the methods ViroViewManager exports on iOS and visionOS", () => {
    expect(sorted(Object.keys(iosCommands()))).toEqual(js);
  });

  it("are dispatched by ViroGameLoopUtils through VIRO_NODE_COMMANDS, not as loose strings", () => {
    const ts = read("components/ViroGameLoopUtils.ts");
    const calls = [...ts.matchAll(/dispatchCommand\(\s*handle,\s*([^,]+),/g)].map((m) => m[1]!.trim());
    expect(calls.length).toBe(Object.keys(VIRO_NODE_COMMANDS).length);
    for (const call of calls) {
      expect(call).toMatch(/^VIRO_NODE_COMMANDS\.\w+$/);
    }
    expect(sorted(calls.map((c) => c.replace("VIRO_NODE_COMMANDS.", "")))).toEqual(
      sorted(Object.keys(VIRO_NODE_COMMANDS))
    );
  });
});

describe("Android command handling", () => {
  it("gives every command its own index", () => {
    const java = read(`${bridge}/utility/ViroCommands.java`);
    const indices: Record<string, number> = {};
    for (const m of java.matchAll(/static final int (\w+_INDEX)\s*=\s*(\d+)/g)) {
      indices[m[1]!] = Number(m[2]);
    }
    const used = androidCommandsMap().map((c) => {
      expect(indices[c.indexConstant]).toBeDefined();
      return indices[c.indexConstant]!;
    });
    expect(new Set(used).size).toBe(used.length);
    // The whole file, too: the video commands share it.
    expect(new Set(Object.values(indices)).size).toBe(Object.keys(indices).length);
  });

  it("pairs each name with the index of the same command", () => {
    for (const c of androidCommandsMap()) {
      expect(c.indexConstant).toBe(c.nameConstant.replace(/_NAME$/, "_INDEX"));
    }
  });

  it("handles every declared command by name and by index", () => {
    const java = read(`${bridge}/component/node/VRTNodeManager.java`);
    const byIndex = nodeManagerMethod("receiveCommand(T view, int commandType");
    const handlers =
      nodeManagerMethod("boolean applyTransformCommand(") +
      nodeManagerMethod("boolean applyAnimationCommand(");
    for (const c of androidCommandsMap()) {
      expect(byIndex).toContain(`case ViroCommands.${c.indexConstant}:`);
      expect(handlers).toContain(`ViroCommands.${c.nameConstant}.equals(commandId)`);
    }
    // And the by-name entry point tries both handlers before deferring to super.
    const byName = java.slice(java.indexOf("receiveCommand(T view, String commandId"));
    expect(byName.slice(0, byName.indexOf("super.receiveCommand"))).toMatch(
      /applyTransformCommand[\s\S]*applyAnimationCommand/
    );
  });
});

describe("flat argument shapes", () => {
  // The iOS interop layer prepends the react tag and passes the rest of the
  // args positionally, so each exported method takes one parameter per arg.
  const args: Record<string, number> = {
    setPosition: 3,
    setRotationEuler: 3,
    setScale: 3,
    playAnimation: 5,
    stopAnimation: 1,
  };

  it("iOS takes the react tag plus one parameter per arg", () => {
    expect(iosCommands()).toEqual(args);
  });

  it("Android reads playAnimation's five args and stopAnimation's one by index", () => {
    const handler = nodeManagerMethod("boolean applyAnimationCommand(");
    expect(handler).toContain("args.size() < 5");
    expect(handler).toMatch(
      /args\.getString\(0\),\s*args\.getBoolean\(1\),\s*\(float\) args\.getDouble\(2\),\s*\(long\) args\.getDouble\(3\),\s*args\.getBoolean\(4\)/
    );
    expect(handler).toMatch(/stopAnimationCommand\([^;]*args\.getBoolean\(0\)\)/);
  });
});

describe("a command does not throw on the main thread", () => {
  it("Android catches a failing animation command and warns", () => {
    const handler = nodeManagerMethod("boolean applyAnimationCommand(");
    expect(handler).toMatch(/catch \(Exception e\)\s*\{\s*ViroLog\.warn/);
  });

  it("Android and iOS warn on an unknown clip and leave the node as it was", () => {
    const java = read(`${bridge}/component/node/VRTNode.java`);
    const javaPlay = java.slice(java.indexOf("public void playAnimationCommand("));
    expect(javaPlay.slice(0, javaPlay.indexOf("public void stopAnimationCommand("))).toMatch(
      /if \(animation == null\) \{\s*mNodeAnimation\.setAnimationName\(previousName\);\s*ViroLog\.warn/
    );

    const mm = read("ios/ViroReact/Views/VRTNode.mm");
    const mmPlay = mm.slice(mm.indexOf("- (void)playAnimationCommand:"));
    expect(mmPlay.slice(0, mmPlay.indexOf("- (void)stopAnimationCommand:"))).toMatch(
      /if \(!animation\) \{\s*nodeAnimation\.animationName = previousName;\s*RCTLogWarn/
    );
  });

  it("iOS drops a command for a node that has unmounted", () => {
    const mm = read("ios/ViroReact/ViroViewManager.mm");
    const dispatch = mm.slice(mm.indexOf("static void VRTDispatchNodeCommand("));
    expect(dispatch.slice(0, dispatch.indexOf("RCTLogError"))).toMatch(/if \(view == nil\) \{[\s\S]*return;/);
  });
});

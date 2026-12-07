/**
 * ViroARImageMarker on the web: under the virtual camera it stands a print in for
 * its target and reports it found once the picture loads; with a live camera it
 * shows nothing, as the web tracker finds planes only.
 */
const mockImages: any[] = [];
const mockGroups: any[] = [];
const mockNodes: any[] = [];
jest.mock("../components/ViroImage.web", () => ({
  ViroImage: (props: any) => {
    mockImages.push(props);
    return null;
  },
}));
jest.mock("../components/ViroNode.web", () => ({
  ViroNode: (props: any) => {
    mockGroups.push(props);
    return props.children;
  },
}));
jest.mock("../components/Web/useViroNode", () => ({
  useViroNode: (props: any) => {
    mockNodes.push(props);
    return 1;
  },
}));

import * as React from "react";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { ViroARImageMarker } from "../components/AR/ViroARImageMarker.web";
import { ViroARTrackingTargets } from "../components/AR/ViroARTrackingTargets.web";
import { ViroARContext } from "../components/Web/ViroWebContext";
import { ViroTrackingState } from "@reactvision/viro-web-renderer";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const poster = { uri: "https://example.com/poster.jpg" };
ViroARTrackingTargets.createTargets({ poster: { source: poster, orientation: "Up", physicalWidth: 0.5 } });

let roots: TestRenderer.ReactTestRenderer[] = [];
afterEach(() => {
  act(() => roots.forEach((r) => r.unmount()));
  roots = [];
});

function mount(virtual: boolean, props: Record<string, unknown>) {
  mockImages.length = 0;
  mockGroups.length = 0;
  mockNodes.length = 0;
  let root!: TestRenderer.ReactTestRenderer;
  act(() => {
    root = TestRenderer.create(
      <ViroARContext.Provider value={{ session: null, anchors: [], trackingState: ViroTrackingState.Normal, virtual }}>
        <ViroARImageMarker {...props} />
      </ViroARContext.Provider>,
    );
  });
  roots.push(root);
  return root;
}

describe("ViroARImageMarker on the web", () => {
  it("keeps each target as it was given, until it is deleted", () => {
    expect(ViroARTrackingTargets.getTarget("poster")).toMatchObject({ source: poster, physicalWidth: 0.5 });
    ViroARTrackingTargets.createTargets({ gone: { source: poster, physicalWidth: 0.1 } });
    ViroARTrackingTargets.deleteTarget("gone");
    expect(ViroARTrackingTargets.getTarget("gone")).toBeUndefined();
  });

  it("stands the print upright in front of the virtual camera, in the anchor's space", () => {
    mount(true, { target: "poster" });
    const node = mockNodes.at(-1);
    expect(node.rotation).toEqual([90, 0, 0]);
    expect(node.position).toEqual([0, 0, -1.4]);
    expect(node.visible).toBe(true);
    const print = mockImages.at(-1);
    expect(print.source).toBe(poster);
    expect(print.width).toBe(0.5);
    expect(print.resizeMode).toBe("ScaleToFit");
    expect(print.rotation).toEqual([-90, 0, 0]);
  });

  it("shows the children and reports the anchor once the picture has loaded", () => {
    const found = jest.fn();
    mount(true, { target: "poster", onAnchorFound: found });
    expect(mockGroups.at(-1).visible).toBe(false);
    expect(found).not.toHaveBeenCalled();
    act(() => mockImages.at(-1).onLoadEnd());
    expect(mockGroups.at(-1).visible).toBe(true);
    expect(found).toHaveBeenCalledTimes(1);
    expect(found.mock.calls[0][0]).toMatchObject({ type: "image", position: [0, 0, -1.4], rotation: [90, 0, 0] });
  });

  it("stands a second print beside the first", () => {
    mount(true, { target: "poster" });
    const first = mockNodes.at(-1).position;
    mount(true, { target: "poster" });
    expect(first).toEqual([0, 0, -1.4]);
    expect(mockNodes.at(-1).position).toEqual([0.65, 0, -1.4]);
  });

  it("shows nothing with a live camera or an unknown target", () => {
    const found = jest.fn();
    expect(mount(false, { target: "poster", onAnchorFound: found }).toJSON()).toBeNull();
    expect(mockImages).toHaveLength(0);
    expect(mount(true, { target: "missing", onAnchorFound: found }).toJSON()).toBeNull();
    expect(mockImages).toHaveLength(0);
    expect(found).not.toHaveBeenCalled();
  });
});

import {
  base64ToFloat32,
  decodeDepthMapResult,
} from "../components/AR/ViroDepthMap";

function floatsToBase64(values: number[]): string {
  const buf = Buffer.alloc(values.length * 4);
  values.forEach((v, i) => buf.writeFloatLE(v, i * 4));
  return buf.toString("base64");
}

describe("getDepthMap decoding", () => {
  it("decodes little-endian float32 base64", () => {
    expect(Array.from(base64ToFloat32(floatsToBase64([0, 1.5, 2.25])))).toEqual(
      [0, 1.5, 2.25]
    );
  });

  it("builds a depth map with confidence and intrinsics", () => {
    const pose = Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? 1 : 0));
    const result = decodeDepthMapResult({
      success: true,
      depthMap: {
        source: "arcore",
        width: 2,
        height: 2,
        depth: floatsToBase64([1, 2, 3, 0]),
        confidenceWidth: 2,
        confidenceHeight: 2,
        confidence: floatsToBase64([1, 0.5, 0, 1]),
        fx: 100,
        fy: 101,
        cx: 1,
        cy: 1,
        cameraToWorld: pose,
      },
    });
    expect(result.success).toBe(true);
    expect(Array.from(result.depthMap!.depth)).toEqual([1, 2, 3, 0]);
    expect(Array.from(result.depthMap!.confidence!)).toEqual([1, 0.5, 0, 1]);
    expect(result.depthMap!.intrinsics).toEqual({
      fx: 100,
      fy: 101,
      cx: 1,
      cy: 1,
    });
    expect(result.depthMap!.cameraToWorld).toEqual(pose);
  });

  it("leaves out unknown intrinsics and missing confidence", () => {
    const result = decodeDepthMapResult({
      success: true,
      depthMap: {
        source: "monocular",
        width: 1,
        height: 1,
        depth: floatsToBase64([2]),
        confidenceWidth: 0,
        confidenceHeight: 0,
        fx: 0,
        fy: 0,
        cx: 0,
        cy: 0,
        cameraToWorld: [],
      },
    });
    expect(result.depthMap!.intrinsics).toBeUndefined();
    expect(result.depthMap!.confidence).toBeUndefined();
    expect(result.depthMap!.confidenceWidth).toBe(0);
  });

  it("rejects a buffer that does not match its size", () => {
    const result = decodeDepthMapResult({
      success: true,
      depthMap: {
        source: "lidar",
        width: 3,
        height: 3,
        depth: floatsToBase64([1]),
      },
    });
    expect(result.success).toBe(false);
  });

  it("passes native failures through", () => {
    expect(decodeDepthMapResult({ success: false, error: "No depth" })).toEqual(
      { success: false, error: "No depth" }
    );
  });
});

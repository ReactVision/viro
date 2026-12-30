/**
 * parseCameraIntrinsics: what the bridges answer to getCameraIntrinsics(), as the app sees it.
 */
import { parseCameraIntrinsics } from "../components/AR/ViroScanStatus";

const GOOD = { success: true, fx: 1450.5, fy: 1451, cx: 959.5, cy: 719.5, width: 1920, height: 1440 };

describe("parseCameraIntrinsics", () => {
  it("hands over the numbers and nothing else", () => {
    expect(parseCameraIntrinsics(JSON.stringify({ ...GOOD, extra: 1 }))).toEqual(GOOD);
  });

  it("keeps the renderer's reason when there are none", () => {
    expect(parseCameraIntrinsics('{"success":false,"error":"No AR scene"}')).toEqual({
      success: false,
      error: "No AR scene",
    });
  });

  it.each([
    ["no answer", null],
    ["an empty answer", ""],
    ["broken JSON", "{"],
    ["null", "null"],
    ["a missing number", JSON.stringify({ ...GOOD, fy: undefined })],
    ["a zero focal length", JSON.stringify({ ...GOOD, fx: 0 })],
    ["an image without a size", JSON.stringify({ ...GOOD, width: 0 })],
  ])("answers success: false for %s", (_name, json) => {
    expect(parseCameraIntrinsics(json)).toEqual({ success: false, error: expect.any(String) });
  });
});

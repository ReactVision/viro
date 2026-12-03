import { ViroScanCapture } from "../components/AR/ViroScanCapture";

const done = {
  success: true,
  durationSec: 12,
  frames: 360,
  depthFrames: 360,
  gpsFixes: 0,
};

function recorder(start = { success: true }) {
  return {
    startRecording: jest.fn(async () => start),
    stopRecording: jest.fn(async () => done),
  };
}

describe("ViroScanCapture", () => {
  afterEach(() => jest.useRealTimers());

  it("records with depth and reports the path and measure", async () => {
    const r = recorder();
    const scan = new ViroScanCapture(r);
    expect(
      await scan.start("/tmp/scan1", { mode: "object", maxDurationS: 0 })
    ).toEqual({ success: true });
    expect(r.startRecording).toHaveBeenCalledWith("/tmp/scan1", {
      depth: true,
    });
    expect(scan.capturing).toBe(true);
    const result = await scan.stop();
    expect(result).toMatchObject({
      success: true,
      path: "/tmp/scan1",
      mode: "object",
      measure: "object",
      timedOut: false,
      frames: 360,
    });
    expect(scan.capturing).toBe(false);
  });

  it("refuses a second capture and unknown modes", async () => {
    const scan = new ViroScanCapture(recorder());
    expect((await scan.start("/a", { mode: "car" as any })).success).toBe(
      false
    );
    await scan.start("/a", { maxDurationS: 0 });
    expect((await scan.start("/b")).success).toBe(false);
  });

  it("passes on a recorder that cannot start", async () => {
    const scan = new ViroScanCapture(
      recorder({ success: false, error: "AR scene not available" } as any)
    );
    expect(await scan.start("/a")).toEqual({
      success: false,
      error: "AR scene not available",
    });
    expect((await scan.stop()).error).toBe("No scan capture is running");
  });

  it("stops by itself after maxDurationS", async () => {
    jest.useFakeTimers();
    const r = recorder();
    const scan = new ViroScanCapture(r);
    await scan.start("/a", { maxDurationS: 5 });
    jest.advanceTimersByTime(5000);
    expect(r.stopRecording).toHaveBeenCalledTimes(1);
    const result = await scan.stop();
    expect(result).toMatchObject({
      timedOut: true,
      path: "/a",
      measure: "room",
    });
    expect(r.stopRecording).toHaveBeenCalledTimes(1);
  });
});

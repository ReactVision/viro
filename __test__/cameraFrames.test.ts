/**
 * captureCameraFrame() and startCameraFrames(): what the bridges are asked and answer.
 */
import { cameraFrameOptions, parseCameraFrame, runCameraFrames } from "../components/AR/ViroCameraFrames";

const POSE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1];
const GOOD = {
  success: true, uri: "file:///a.jpg", width: 640, height: 480, fx: 500, fy: 501, cx: 319.5, cy: 239.5,
  worldFromCamera: POSE, timestamp: 12.5, displayRotation: 90,
};
const frame = (timestamp: number) => parseCameraFrame(JSON.stringify({ ...GOOD, timestamp }));
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe("cameraFrameOptions", () => {
  it("fills in the defaults", () => {
    expect(cameraFrameOptions()).toEqual({ maxSide: 1920, quality: 0.9, format: "jpeg", output: "file" });
  });
  it("keeps the numbers in range", () => {
    expect(cameraFrameOptions({ maxSide: 2, quality: 7 })).toMatchObject({ maxSide: 16, quality: 1 });
    expect(cameraFrameOptions({ maxSide: NaN, quality: NaN })).toMatchObject({ maxSide: 1920, quality: 0.9 });
  });
});

describe("parseCameraFrame", () => {
  it("hands over a file or base64, not both", () => {
    expect(parseCameraFrame(JSON.stringify({ ...GOOD, extra: 1 }))).toEqual(GOOD);
    const { uri, ...rest } = GOOD;
    expect(parseCameraFrame(JSON.stringify({ ...rest, base64: "AA==" }))).toEqual({ ...rest, base64: "AA==" });
  });
  it("keeps the renderer's reason", () => {
    expect(parseCameraFrame('{"success":false,"error":"No AR scene"}')).toEqual({ success: false, error: "No AR scene" });
  });
  it.each([
    ["no answer", null],
    ["broken JSON", "{"],
    ["no image", JSON.stringify({ ...GOOD, uri: "" })],
    ["a short pose", JSON.stringify({ ...GOOD, worldFromCamera: [1] })],
    ["a zero focal length", JSON.stringify({ ...GOOD, fx: 0 })],
  ])("answers success: false for %s", (_name, json) => {
    expect(parseCameraFrame(json)).toEqual({ success: false, error: expect.any(String) });
  });
});

describe("runCameraFrames", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("asks at the given rate and stops", async () => {
    let t = 0;
    const capture = jest.fn(async () => frame(++t));
    const seen: number[] = [];
    const stop = runCameraFrames(capture, { fps: 10 }, (f) => void seen.push(f.timestamp));
    await flush();
    expect(capture).toHaveBeenCalledWith({ maxSide: 640, output: "base64" });
    for (let i = 0; i < 3; i++) {
      jest.advanceTimersByTime(100);
      await flush();
    }
    expect(seen).toEqual([1, 2, 3, 4]);
    stop();
    jest.advanceTimersByTime(1000);
    await flush();
    expect(seen).toHaveLength(4);
  });

  it("waits for a slow reader", async () => {
    let t = 0;
    let done = () => {};
    const capture = jest.fn(async () => frame(++t));
    const stop = runCameraFrames(capture, { fps: 30 }, () => new Promise<void>((r) => (done = r)));
    await flush();
    jest.advanceTimersByTime(5000);
    await flush();
    expect(capture).toHaveBeenCalledTimes(1);
    done();
    await flush();
    jest.advanceTimersByTime(100);
    await flush();
    expect(capture).toHaveBeenCalledTimes(2);
    stop();
  });

  it("skips a repeated frame, and reports errors and goes on", async () => {
    const answers = [frame(1), frame(1), { success: false as const, error: "No AR scene" }, frame(2)];
    const onFrame = jest.fn();
    const onError = jest.fn();
    const stop = runCameraFrames(async () => answers.shift()!, { fps: 10 }, onFrame, onError);
    for (let i = 0; i < 3; i++) {
      await flush();
      jest.advanceTimersByTime(100);
    }
    await flush();
    stop();
    expect(onFrame).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith("No AR scene");
  });
});

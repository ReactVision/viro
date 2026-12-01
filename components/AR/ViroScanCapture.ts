/**
 * Copyright © 2026 ReactVision
 *
 * ReactVision Scan capture: an AR session recording with the settings a
 * reconstruction needs, for ViroScan to turn into a mesh and its
 * measurements.json. The recording format is the session recorder's
 * (video.mp4 + session.jsonl, with depth when the device has it), so a capture
 * uploads to ViroScan like any recording; `measure` in the result is the value
 * to send with it.
 */

"use strict";

import type {
  ViroRecordingOptions,
  ViroRecordingResult,
} from "../Types/ViroEvents";

export type ViroScanCaptureMode = "room" | "object";

export type ViroScanCaptureOptions = {
  /** What is being scanned: a room (default) or an object walked around. */
  mode?: ViroScanCaptureMode;
  /** Record LiDAR / ARCore depth when the device has it. Default true. */
  depth?: boolean;
  /** Stops the capture by itself after this many seconds. Default 180. */
  maxDurationS?: number;
};

export type ViroScanCaptureResult = ViroRecordingResult & {
  /** The recording's directory, to zip and upload. */
  path?: string;
  mode: ViroScanCaptureMode;
  /** ViroScan's `measure` for this capture. */
  measure: ViroScanCaptureMode;
  /** True when maxDurationS ended the capture. */
  timedOut: boolean;
};

type Recorder = {
  startRecording: (
    dir: string,
    options?: ViroRecordingOptions
  ) => Promise<{ success: boolean; error?: string }>;
  stopRecording: () => Promise<ViroRecordingResult>;
};

const EMPTY: ViroRecordingResult = {
  success: false,
  durationSec: 0,
  frames: 0,
  depthFrames: 0,
  gpsFixes: 0,
};

export class ViroScanCapture {
  private dir: string | null = null;
  private mode: ViroScanCaptureMode = "room";
  private timer: ReturnType<typeof setTimeout> | undefined;
  private autoStopped: Promise<ViroScanCaptureResult> | null = null;

  constructor(private readonly recorder: Recorder) {}

  get capturing(): boolean {
    return this.dir !== null && this.autoStopped === null;
  }

  async start(
    outputDir: string,
    options: ViroScanCaptureOptions = {}
  ): Promise<{ success: boolean; error?: string }> {
    if (this.dir !== null)
      return { success: false, error: "A scan capture is already running" };
    const mode = options.mode ?? "room";
    if (mode !== "room" && mode !== "object")
      return { success: false, error: `Unknown scan mode: ${mode}` };
    const started = await this.recorder.startRecording(outputDir, {
      depth: options.depth ?? true,
    });
    if (!started?.success)
      return {
        success: false,
        error: started?.error ?? "Could not start recording",
      };
    this.dir = outputDir;
    this.mode = mode;
    this.autoStopped = null;
    const maxS = options.maxDurationS ?? 180;
    if (maxS > 0) {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.autoStopped = this.finish(true);
      }, maxS * 1000);
    }
    return { success: true };
  }

  /** Stops the capture (or returns the result of one maxDurationS already stopped). */
  async stop(): Promise<ViroScanCaptureResult> {
    if (this.autoStopped) {
      const done = this.autoStopped;
      this.autoStopped = null;
      return done;
    }
    if (this.dir === null) {
      return {
        ...EMPTY,
        error: "No scan capture is running",
        mode: this.mode,
        measure: this.mode,
        timedOut: false,
      };
    }
    return this.finish(false);
  }

  private async finish(timedOut: boolean): Promise<ViroScanCaptureResult> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    const dir = this.dir;
    const mode = this.mode;
    let result: ViroRecordingResult;
    try {
      result = (await this.recorder.stopRecording()) ?? {
        ...EMPTY,
        error: "No result from the recorder",
      };
    } catch (e: any) {
      result = { ...EMPTY, error: e?.message ?? String(e) };
    }
    this.dir = null;
    return {
      ...result,
      path: result.success && dir ? dir : undefined,
      mode,
      measure: mode,
      timedOut,
    };
  }
}

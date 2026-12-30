/**
 * Copyright (c) 2017-present, Viro Media, Inc.
 * All rights reserved.
 *
 * This source code is licensed under the BSD-style license found in the
 * LICENSE file in the root directory of this source tree. An additional grant
 * of patent rights can be found in the PATENTS file in the same directory.
 *
 * @providesModule ViroARSceneNavigator
 * @flow
 */

"use strict";

import * as React from "react";
import {
  findNodeHandle,
  NativeModules,
  NativeSyntheticEvent,
  Platform,
  processColor,
  requireNativeComponent,
  StyleSheet,
  Text,
  View,
  ViewProps,
} from "react-native";
import { withoutRootTag } from "../Utilities/ViroAppProps";
import { isQuest, isVisionOS } from "../Utilities/ViroPlatform";
import { warnUnsupported } from "../Utilities/ViroUnsupported";
import { unsupportedSpaceSetup } from "../Utilities/ViroSpaceSetup";
import {
  isLocationTransform,
  parseScanDiagnostics,
  parseScanStatus,
  parseVPSLocalization,
  parseVPSMapLoadResult,
  parseCameraIntrinsics,
  parseVPSQueryFrame,
  parseWorldMeshStats,
  withHostDiagnostics,
  withScanDiagnostics,
} from "./ViroScanStatus";
import { cameraFrameOptions, parseCameraFrame, runCameraFrames } from "./ViroCameraFrames";
import {
  uploadScanRecording as vpsUploadScanRecording,
  ViroVPSScan,
  ViroVPSScanTarget,
  ViroVPSScanUploadOptions,
} from "./ViroVPSScanUpload";
import { bytesToBase64 } from "./ViroVPSMapDownload";
import { decodeDepthMapResult } from "./ViroDepthMap";
import {
  ViroScanCapture,
  type ViroScanCaptureOptions,
  type ViroScanCaptureResult,
} from "./ViroScanCapture";
import { withMissingModuleFallback } from "../Utilities/ViroNativeModule";
import {
  sendViroUsagePing,
  ViroUsagePingSuppressed,
} from "../Utilities/ViroUsagePing";
import {
  ViroWorldOrigin,
  ViroProvider,
  ViroHostCloudAnchorResult,
  ViroSharedFrameResult,
  ViroCloudAnchorStatus,
  ViroResolveCloudAnchorResult,
  ViroFinishScanResult,
  ViroScanDiagnostics,
  ViroScanStatus,
  ViroWorldMeshSnapshotResult,
  ViroWorldMeshLoadResult,
  ViroGeospatialSupportResult,
  ViroLocationAccuracyResult,
  ViroEarthTrackingStateResult,
  ViroRecordingStatus,
  ViroRecordingOptions,
  ViroCaptureConditions,
  ViroRecordingResult,
  ViroGeospatialPoseResult,
  ViroVPSAvailabilityResult,
  ViroCreateGeospatialAnchorResult,
  ViroQuaternion,
  ViroSemanticSupportResult,
  ViroSemanticLabelFractionsResult,
  ViroDepthMapResult,
  ViroSemanticLabelFractionResult,
  ViroSemanticLabel,
  ViroMonocularDepthSupportResult,
  ViroMonocularDepthModelAvailableResult,
  ViroMonocularDepthPreferenceResult,
  ViroDepthOcclusionSupportResult,
  ViroGeospatialSetupStatusResult,
  ViroVPSMapLoadResult,
  ViroCameraIntrinsicsResult,
  ViroCameraFrame,
  ViroCameraFrameOptions,
  ViroBodyTrackingEvent,
  ViroCameraFrameResult,
  ViroCameraFramesOptions,
  ViroCameraZoomResult,
  ViroTorchResult,
  ViroVPSQueryFrameResult,
  ViroVPSLocalizationResult,
  ViroTrackingReason,
  ViroTrackingState,
  ViroARSessionError,
} from "../Types/ViroEvents";
import { ViroARTrackingRelayContext } from "./ViroARScene";
import {
  Viro3DPoint,
  ViroNativeRef,
  ViroScene,
  ViroSceneDictionary,
} from "../Types/ViroUtils";
import {
  ViroWorldMeshConfig,
  ViroWorldMeshStats,
  ViroWorldMeshStatsResult,
} from "../Types/ViroWorldMesh";

const ViroARSceneNavigatorModule = withMissingModuleFallback(
  NativeModules.VRTARSceneNavigatorModule,
  "VRTARSceneNavigatorModule"
);

const SHARED_FRAME_UNSUPPORTED = "Shared frames are only available on Meta Quest";

/** Longer than the read takes on a ready session; see _getScanDiagnostics. */
const SCAN_DIAGNOSTICS_TIMEOUT_MS = 1500;

let mathRandomOffset = 0;

/**
 * Occlusion mode determines how virtual content is occluded by real-world objects.
 */
export type ViroOcclusionMode = "disabled" | "depthBased" | "peopleOnly";

type Props = ViewProps & {
  /**
   * ViroARSceneNavigator uses "scene" objects like the following to
   * describe a scene.
   */
  initialScene: {
    /**
     * The React Class to render for this scene.
     */
    scene: () => React.JSX.Element;
  };
  initialSceneKey?: string;

  /**
   * Optional fallback rendered when this navigator is mounted on a Meta Quest
   * device (where AR is not supported). When omitted, a default message view
   * is rendered. Pass `null` to render nothing.
   */
  questFallback?: React.ReactNode;

  /**
   * Optional fallback rendered when this navigator is mounted on Apple Vision Pro, where the AR
   * subsystem is not part of the visionOS renderer. When omitted, a default message view is
   * rendered. Pass `null` to render nothing.
   */
  visionOSFallback?: React.ReactNode;

  autofocus?: boolean;
  /**
   * iOS only props! Note: these props may change as the underlying platforms coalesce in features.
   */
  worldAlignment?: "Gravity" | "GravityAndHeading" | "Camera";

  videoQuality?: "High" | "Low";
  numberOfTrackedImages?: number;
  viroAppProps?: any; // TODO: what is the type of this?
  /**
   * Renderer settings that can be used to enable or disable various
   * renderer capabilities and algorithms.
   */
  hdrEnabled?: boolean;
  pbrEnabled?: boolean;
  bloomEnabled?: boolean;
  shadowsEnabled?: boolean;
  multisamplingEnabled?: boolean;

  /**
   * Enable AR occlusion so real-world objects properly hide virtual content.
   * Requires a device with depth sensing capability.
   *
   * @default "disabled"
   */
  occlusionMode?: ViroOcclusionMode;

  /**
   * Enables depth sensing without activating occlusion rendering.
   * Virtual objects will NOT be occluded by real-world surfaces, but depth data
   * will be available for hit tests (DepthPoint type) and distance measurement.
   *
   * If occlusionMode="depthBased" is also set, occlusionMode takes precedence.
   *
   * Android: requires ARCore Depth API support (ARCore 1.18+).
   * iOS: uses LiDAR on supported devices, monocular depth estimator as fallback.
   *
   * @default false
   */
  depthEnabled?: boolean;

  /**
   * Asks the AR session to measure depth for recording, so
   * `startRecording(outputDir, { depth: true })` can write it. Set it when the navigator
   * mounts: switching depth on reconfigures the AR session, which can make tracking jump,
   * so it is not done when recording starts. Combined with what `occlusionMode`,
   * `depthEnabled` and `worldMeshEnabled` already ask for; it never turns their depth off.
   *
   * iOS: LiDAR scene depth, on devices that have it; others are unaffected.
   * Android: ARCore's Depth API, on devices that support it; others are unaffected.
   *
   * @default false
   */
  depthCaptureEnabled?: boolean;

  /**
   * @platform ios
   *
   * [Debug] Enable depth debug visualization to see how the depth texture is being sampled.
   * When enabled, the camera background will show a color overlay representing depth values:
   * - Magenta = No depth data
   * - Red = Very close (0-1m)
   * - Yellow = Medium (1-3m)
   * - Green = Medium-far (3-5m)
   * - Cyan = Far (5-10m)
   * - Blue = Very far (10m+)
   *
   * @default false
   */
  depthDebugEnabled?: boolean;

  /**
   * Enable semantic segmentation debug visualization. When enabled, the camera
   * background shows a color overlay for each real-world category (sky, building, tree,
   * road, sidewalk, terrain, structure, object, vehicle, person, water).
   * Requires `setSemanticModeEnabled(true)` to be called on the scene navigator first.
   *
   * @default false
   */
  semanticDebugEnabled?: boolean;

  /**
   * Confidence threshold (0.0–1.0) below which semantic labels are discarded (treated
   * as unlabeled = 0) before the texture is uploaded to the GPU. Higher values reduce
   * noise and boundary blinking at the cost of smaller labeled regions.
   *
   * Only used on Android (ARCore provides per-pixel confidence). On iOS, ARKit's
   * segmentation is already temporally smoothed by the OS.
   *
   * @default 0.0
   */
  semanticConfidenceThreshold?: number;

  /**
   * [iOS Only] Prefer monocular depth estimation over LiDAR.
   * When true, monocular depth will be used even on devices with LiDAR.
   *
   * Monocular depth is automatically used on non-LiDAR devices when depth-based
   * occlusion is enabled. This prop allows forcing monocular depth on LiDAR devices.
   *
   * Useful for:
   * - Consistency across all device types (same depth method)
   * - Testing/comparison purposes
   * - Extended range beyond LiDAR's ~5m limit
   *
   * Requires:
   * - iOS 14.0+
   * - Neural Engine (A12 Bionic or newer)
   * - DepthPro.mlmodelc bundled in ViroKit
   *
   * @default false
   * @platform ios
   */
  preferMonocularDepth?: boolean;

  /**
   * Calibration scale applied to monocular depth values before use in occlusion.
   * 1.0 (default) = no change. Use < 1.0 if the model overestimates distances
   * (virtual objects visible through real surfaces). Use > 1.0 if it underestimates.
   * Typical tuning range: 0.7 – 1.3.
   *
   * @default 1.0
   * @platform ios
   */
  monocularDepthScale?: number;

  /**
   * Maximum inference rate for monocular depth (default: 5).
   * Lower values reduce device heat. Thermal state automatically
   * overrides this downward: Fair→3fps, Serious→2fps, Critical→stopped.
   * 3fps is barely perceptible for occlusion; 5fps is very smooth.
   *
   * @default 5
   * @platform ios
   */
  monocularDepthTargetFPS?: number;

  /**
   * Use the front (selfie) camera as the AR session background.
   *
   * **iOS** requires the optional `@reactvision/react-viro-face-tracking` package: it holds the
   * only reference to ARKit's TrueDepth face-tracking API, which is kept out of core ViroKit so
   * that apps without a front-camera feature pass App Store review 2.5.1. Without the package,
   * this prop has no effect on iOS.
   *
   * **Android needs no extra package.** ARCore Augmented Faces is wired into core — there is no
   * store restriction to work around — so this prop works with `@reactvision/react-viro` alone.
   *
   * World tracking, plane detection, and LiDAR are unavailable in this mode on both platforms.
   *
   * For a plain selfie feed without face tracking (no TrueDepth), use
   * `ViroCameraTexture` with `cameraPosition="front"` instead.
   *
   * @default false
   * @platform ios, android
   */
  frontCameraEnabled?: boolean;

  /**
   * Track a person's body with the rear camera, for `onBodyTracking`. Needs an iPhone or iPad
   * with an A12 chip or later. There is no LiDAR depth, world mesh or object detection while
   * it is on, and it has no effect with `frontCameraEnabled`.
   *
   * @default false
   * @platform ios
   */
  bodyTrackingEnabled?: boolean;

  /**
   * The bodies in view, up to 30 times a second while `bodyTrackingEnabled` is on, and once
   * with none when the last one leaves. On a device that cannot track bodies it is called
   * once, with `supported: false`.
   */
  onBodyTracking?: (event: ViroBodyTrackingEvent) => void;

  /**
   * The most frames a second to draw. iOS draws at 60 unless asked for more: 120 needs a
   * ProMotion screen and `CADisableMinimumFrameDurationOnPhone` in Info.plist, which the
   * config plugin sets. The camera
   * itself gives at most 60 images a second, so only the scene over it is smoother. Drawing at 120 uses
   * more battery. Android draws at the rate of the camera and ignores this.
   *
   * @platform ios
   */
  maxFrameRate?: number;

  /**
   * Cloud and geospatial anchor provider.
   * Set to `"reactvision"` (default) for the ReactVision backend,
   * `"arcore"` for Google Cloud Anchors, or `"none"` to disable.
   *
   * Replaces the old `cloudAnchorProvider` / `geospatialAnchorProvider` props,
   * which are now deprecated. Both providers are set to the same value.
   *
   * @default "reactvision"
   * @platform ios,android
   */
  provider?: ViroProvider;

  /**
   * @deprecated Use `provider`. Only used when `provider` is not set.
   */
  cloudAnchorProvider?: ViroProvider;

  /**
   * @deprecated Use `provider`. Only used when `provider` is not set.
   */
  geospatialAnchorProvider?: ViroProvider;

  /**
   * Enable world mesh for physics collision with real-world surfaces.
   * When enabled, virtual physics objects will collide with detected
   * real-world geometry (floors, walls, tables, etc.).
   *
   * Requires depth sensing capability:
   * - iOS: LiDAR scanner (iPhone 12 Pro+, iPad Pro 2020+)
   * - Android: ToF sensor or ARCore Depth API support
   *
   * @default false
   * @platform ios,android
   */
  worldMeshEnabled?: boolean;

  /**
   * Configuration for world mesh generation and physics properties.
   * Only used when worldMeshEnabled is true.
   */
  worldMeshConfig?: ViroWorldMeshConfig;

  /**
   * Statistics about the world mesh, delivered on every update.
   *
   * @deprecated This event has never fired, and does not fire in 3.0.0. `VROARScene` calls its
   * delegate on every mesh update, but neither the iOS nor the Android bridge forwards that call,
   * so nothing reaches JS. Poll {@link ViroARSceneNavigatorMethods.getWorldMeshStats} instead — it
   * returns the same numbers plus whether capture is on at all.
   *
   * It is kept here rather than deleted so existing code keeps compiling, and marked so that no
   * new code is written against it. Wiring it is tracked for a later release, and will also decide
   * where it belongs: the renderer emits it from the scene, while this prop sits on the navigator.
   */
  onWorldMeshUpdated?: (stats: ViroWorldMeshStats) => void;

  /**
   * The current scene's tracking updates, as its `ViroARScene`'s own
   * `onTrackingUpdated` receives them, without the scene having to pass them
   * up. Scenes not on top of the stack are not reported.
   */
  onTrackingUpdated?: (
    state: ViroTrackingState,
    reason: ViroTrackingReason
  ) => void;

  /**
   * The AR session could not start, so the view would otherwise stay blank: the
   * camera is denied, ARCore is missing, declined or out of date, or the device
   * cannot track. `error` is one of {@link ViroARSessionErrorCode}. Check
   * `isARSupportedOnDevice()` before mounting to avoid most of these.
   */
  onARSessionError?: (error: ViroARSessionError) => void;
};

type State = {
  sceneDictionary: ViroSceneDictionary;
  sceneHistory: string[];
  currentSceneIndex: number;
  // Internal key for forcing remount on Android tab switches
  internalRemountKey: number;
};

/**
 * ViroARSceneNavigator is used to transition between multiple AR Scenes.
 */
export class ViroARSceneNavigator extends React.Component<Props, State> {
  static _questWarningLogged = false;
  static _visionOSWarningLogged = false;
  static contextType = ViroUsagePingSuppressed;
  declare context: React.ContextType<typeof ViroUsagePingSuppressed>;
  // The native navigator. Native calls take its tag, never findNodeHandle(this),
  // which is the View that wraps it to carry the caller's style.
  _component: ViroNativeRef = null;
  // The navigator's handle from the last successful startRecording: its screen can close
  // before the stop, and findNodeHandle answers null once it has unmounted.
  _recordingNodeHandle: number | null = null;

  constructor(props: Props) {
    super(props);
    let initialSceneTag = this.props.initialSceneKey;
    if (initialSceneTag == null) {
      initialSceneTag = this.getRandomTag();
    }
    const scene = {
      sceneClass: this.props.initialScene,
      tag: initialSceneTag,
      referenceCount: 1,
    };
    const sceneDict: ViroSceneDictionary = {};
    sceneDict[scene.tag] = scene;
    this.state = {
      sceneDictionary: sceneDict,
      sceneHistory: [scene.tag],
      currentSceneIndex: 0,
      internalRemountKey: 0,
    };
  }

  componentDidMount() {
    if (!this.context) {
      sendViroUsagePing("ar", {
        provider: this.props.provider ?? "reactvision",
        occlusion_mode: this.props.occlusionMode,
        depth_enabled: this.props.depthEnabled,
        world_mesh_enabled: this.props.worldMeshEnabled,
        front_camera_enabled: this.props.frontCameraEnabled,
        world_alignment: this.props.worldAlignment,
      });
    }
    // Apply initial prefer monocular depth setting if provided
    if (this.props.preferMonocularDepth !== undefined) {
      this._setPreferMonocularDepth(this.props.preferMonocularDepth);
    }
    this._reportNoBodyTracking();
  }

  /** Android has no body tracking: the app is told as on an iPhone that cannot. */
  _reportNoBodyTracking = () => {
    if (!this.props.bodyTrackingEnabled || Platform.OS === "ios") return;
    warnUnsupported("bodyTrackingEnabled", "Android", "ARCore does not track bodies.");
    this.props.onBodyTracking?.({ supported: false, bodies: [] });
  };

  _onBodyTracking = (event: NativeSyntheticEvent<ViroBodyTrackingEvent>) => {
    const { supported, bodies } = event.nativeEvent;
    this.props.onBodyTracking?.({ supported, bodies });
  };

  componentDidUpdate(prevProps: Props) {
    if (!prevProps.bodyTrackingEnabled) this._reportNoBodyTracking();
    // Handle monocular depth preference prop changes
    if (
      this.props.preferMonocularDepth !== undefined &&
      prevProps.preferMonocularDepth !== this.props.preferMonocularDepth
    ) {
      this._setPreferMonocularDepth(this.props.preferMonocularDepth);
    }
  }

  /**
   * [Android Only - Internal]
   * Handle tab switch detection from native side.
   * This is called automatically when the native view detects it was reattached
   * to the window after being detached (tab switching scenario).
   */
  _onARSessionError = (event: NativeSyntheticEvent<ViroARSessionError>) => {
    this.props.onARSessionError?.(event.nativeEvent);
  };

  _onTabSwitch = () => {
    if (require('react-native').Platform.OS === 'android') {
      // Increment internal key to force a remount with fresh GL context
      this.setState((prevState) => ({
        internalRemountKey: prevState.internalRemountKey + 1,
      }));
    }
  };

  componentWillUnmount() {
    this._cameraFrameStops.forEach((stop) => stop());
    // Explicitly trigger native cleanup to prevent memory leaks
    // This ensures ARSession is properly paused and GL resources are released
    const nodeHandle = findNodeHandle(this._component);
    if (nodeHandle) {
      ViroARSceneNavigatorModule.cleanup(nodeHandle);
    }
  }

  /**
   * Starts recording video of the Viro renderer and external audio
   *
   * @param fileName - name of the file (without extension)
   * @param saveToCameraRoll - whether or not the file should also be saved to the camera roll
   * @param onError - callback function that accepts an errorCode.
   */
  _startVideoRecording = (
    fileName: string,
    saveToCameraRoll: boolean,
    // TODO: What are the errorCodes? make a type for this
    onError: (errorCode: number) => void
  ) => {
    ViroARSceneNavigatorModule.startVideoRecording(
      findNodeHandle(this._component),
      fileName,
      saveToCameraRoll,
      onError
    );
  };

  /**
   * Stops recording the video of the Viro Renderer.
   *
   * returns Object w/ success, url and errorCode keys.
   * @returns Promise that resolves when the video has stopped recording.
   */
  _stopVideoRecording = async () => {
    return await ViroARSceneNavigatorModule.stopVideoRecording(
      findNodeHandle(this._component)
    );
  };

  /**
   * Takes a screenshot of the Viro renderer
   *
   * @param fileName - name of the file (without extension)
   * @param saveToCameraRoll - whether or not the file should also be saved to the camera roll
   * returns Object w/ success, url and errorCode keys.
   */
  _takeScreenshot = async (fileName: string, saveToCameraRoll: boolean) => {
    return await ViroARSceneNavigatorModule.takeScreenshot(
      findNodeHandle(this._component),
      fileName,
      saveToCameraRoll
    );
  };

  /**
   * @todo document _project
   *
   * @param point
   * @returns
   */
  _project = async (point: Viro3DPoint) => {
    return await ViroARSceneNavigatorModule.project(
      findNodeHandle(this._component),
      point
    );
  };

  /**
   * TODO: Document _unproject
   *
   * @param point
   * @returns
   */
  _unproject = async (point: Viro3DPoint) => {
    return await ViroARSceneNavigatorModule.unproject(
      findNodeHandle(this._component),
      point
    );
  };

  /**
   * Gets a random tag string.
   *
   * @returns a random tag.
   */
  getRandomTag = () => {
    const randomTag = Math.random() + mathRandomOffset;
    mathRandomOffset++;
    return randomTag.toString();
  };

  /**
   * Pushes a scene and reference it with the given key if provided.
   * If the scene has been previously pushed, we simply show the scene again.
   * Note that the back history order of which scenes were pushed is preserved.
   * Also note that scenes are reference counted and only a unique set of
   * scenes are stored and mapped to within sceneDictionary.
   *
   * Can take in either 1 or two parameters in the form:
   * push ("sceneKey");
   * push ("sceneKey", scene);
   * push (scene);
   *
   * @todo use Typescript function overloading rather than this inaccurate solution
   * @todo document parameters
   */
  push = (param1?: ViroScene | string, param2?: ViroScene) => {
    let sceneKey = undefined;
    let scene = undefined;
    if (typeof param1 == "string") {
      sceneKey = param1;
      scene = param2;
    } else {
      scene = param1;
    }

    if (scene == undefined && sceneKey == undefined) {
      console.log(
        "ERROR: pushing requires either the scene tag, or both the tag and scene."
      );
      return;
    } else if (
      scene == undefined &&
      sceneKey != undefined &&
      !(sceneKey in this.state.sceneDictionary)
    ) {
      console.log(
        "ERROR: Cannot push with a new sceneKey with no associated scene."
      );
      return;
    }

    if (
      sceneKey == undefined ||
      (typeof sceneKey == "string" && sceneKey.trim().length <= 0)
    ) {
      sceneKey = this.getRandomTag();
    }

    this.incrementSceneReference(scene as ViroScene, sceneKey, false);
    this.addToHistory(sceneKey);
  };

  /**
   * Replace the top scene in the stack with the given scene. The remainder of the back
   * history is kept in the same order as before.
   *
   * Can take in either 1 or two parameters in the form:
   * replace ("sceneKey");
   * replace ("sceneKey", scene);
   * replace (scene);
   *
   * @todo use Typescript function overloading rather than this inaccurate solution
   * @todo document parameters
   */
  replace = (param1?: ViroScene | string, param2?: ViroScene) => {
    let sceneKey = undefined;
    let scene = undefined;
    if (typeof param1 == "string") {
      sceneKey = param1;
      scene = param2;
    } else {
      scene = param1;
    }

    if (scene == undefined && sceneKey == undefined) {
      console.log(
        "ERROR: replacing requires either the scene tag, or both the tag and scene."
      );
      return;
    } else if (
      scene == undefined &&
      sceneKey != undefined &&
      !(sceneKey in this.state.sceneDictionary)
    ) {
      console.log(
        "ERROR: Cannot replace with a new sceneKey with no associated scene."
      );
      return;
    }

    if (
      sceneKey == undefined ||
      (typeof sceneKey == "string" && sceneKey.trim().length <= 0)
    ) {
      sceneKey = this.getRandomTag();
    }

    // The scene being replaced is released below, so keep its definition for
    // when the same key is re-added.
    if (scene == undefined) {
      scene = this.state.sceneDictionary[sceneKey]?.sceneClass;
    }

    // Pop 1 off the scene history (do not use popN because in this case we allow
    // popping the root), then push this scene
    this.decrementReferenceForLastNScenes(1);
    this.popHistoryByN(1);
    this.incrementSceneReference(scene as ViroScene, sceneKey, false);
    this.addToHistory(sceneKey);
  };

  /**
   * Jumps to a given scene that had been previously pushed. If the scene was not pushed, we
   * then push and jump to it. The back history is re-ordered such that jumped to scenes are
   * re-ordered to the front. As such, only the back order of sequential jumps are preserved.
   *
   * Can take in either 1 or two parameters in the form:
   * jump ("sceneKey");
   * jump ("sceneKey", scene);
   * jump (scene);
   *
   * @todo use Typescript function overloading rather than this inaccurate solution
   * @todo document parameters
   */
  jump = (param1?: ViroScene | string, param2?: ViroScene) => {
    let sceneKey = undefined;
    let scene = undefined;
    if (typeof param1 == "string") {
      sceneKey = param1;
      scene = param2;
    } else {
      scene = param1;
    }

    if (scene == undefined && sceneKey == undefined) {
      console.log(
        "ERROR: jumping requires either the scene tag, or both the tag and scene."
      );
      return;
    } else if (
      scene == undefined &&
      sceneKey != undefined &&
      !(sceneKey in this.state.sceneDictionary)
    ) {
      console.log(
        "ERROR: Cannot jump with a new sceneKey with no associated scene."
      );
      return;
    }

    if (
      sceneKey == undefined ||
      (typeof sceneKey == "string" && sceneKey.trim().length <= 0)
    ) {
      sceneKey = this.getRandomTag();
    }

    this.incrementSceneReference(scene as ViroScene, sceneKey, true);
    this.reorderHistory(sceneKey);
  };

  /**
   * Pop 1 screen from the stack.
   */
  pop = () => {
    this.popN(1);
  };

  /**
   * Pop n screens from the stack.
   *
   * @param n number of scenes to pop
   * @returns void
   */
  popN = (n: number) => {
    if (n === 0) {
      return;
    }

    if (this.state.sceneHistory.length - n <= 0) {
      console.log(
        "WARN: Attempted to pop the root scene in ViroARSceneNavigator!"
      );
      return;
    }

    this.decrementReferenceForLastNScenes(n);
    this.popHistoryByN(n);
  };

  /**
   * Increments the reference count for a scene within sceneDictionary that is
   * mapped to the given sceneKey. If no scenes are found / mapped, we create
   * one, initialize it with a reference count of 1, and store it within the
   * sceneDictionary for future reference.
   *
   * @todo TODO: Document parameters.
   */
  incrementSceneReference = (
    scene: ViroScene,
    sceneKey: string,
    limitOne: boolean
  ) => {
    this.setState((prev) => {
      const sceneDictionary = { ...prev.sceneDictionary };
      const existing = sceneDictionary[sceneKey] ?? {
        sceneClass: scene,
        tag: sceneKey,
        referenceCount: 0,
      };

      // Update the scene's reference count and then the sceneDictionary
      const referenceCount =
        limitOne && existing.referenceCount >= 1
          ? existing.referenceCount
          : existing.referenceCount + 1;
      sceneDictionary[sceneKey] = { ...existing, referenceCount };
      return { sceneDictionary };
    });
  };

  /**
   * Decrements the reference count for the last N scenes within
   * the sceneHistory by 1. If nothing else references that given scene
   * (counts equals 0), we then remove that scene from sceneDictionary.
   *
   * @param n number to decrement by.
   */
  decrementReferenceForLastNScenes = (n: number) => {
    this.setState((prev) => {
      const { sceneHistory } = prev;
      // the root never pops: two pops queued in one tick both passed popN's
      // guard on the same stale state, so count against the history as it is now
      const k = Math.min(n, sceneHistory.length - 1);
      if (k <= 0) {
        return null;
      }
      const sceneDictionary = { ...prev.sceneDictionary };

      // Now update and release any reference counts
      for (let i = 1; i <= k; i++) {
        const sceneTag = sceneHistory[sceneHistory.length - i];
        const scene = sceneDictionary[sceneTag];
        if (scene == undefined) {
          continue;
        }
        const referenceCount = scene.referenceCount - 1;
        if (referenceCount <= 0) {
          delete sceneDictionary[sceneTag];
          this._trackingRelays.delete(sceneTag);
        } else {
          sceneDictionary[sceneTag] = { ...scene, referenceCount };
        }
      }
      return { sceneDictionary };
    });
  };

  /**
   * Adds the given sceneKey to the sceneHistory and updates the currentSceneIndex to point
   * to the scene on the top of the history stack (the most recent scene).
   *
   * @param sceneKey scene to insert into the stack.
   */
  addToHistory = (sceneKey: string) => {
    this.setState((prev) => ({
      currentSceneIndex: this.getSceneIndex(sceneKey, prev.sceneDictionary),
      sceneHistory: prev.sceneHistory.concat([sceneKey]),
    }));
  };

  /**
   * Instead of preserving history, we find the last pushed sceneKey within the history stack
   * matching the given sceneKey and re-order it to the front. We then update the
   * currentSceneIndex to point to the scene on the top of the history stack
   * (the most recent scene).
   *
   * @param sceneKey scene to put at the top of the stack.
   */
  reorderHistory = (sceneKey: string) => {
    this.setState((prev) => {
      // Find the last sceneKey within sceneHistory and remove it.
      const sceneHistory = [...prev.sceneHistory];
      for (let i = sceneHistory.length - 1; i >= 0; i--) {
        if (sceneKey == sceneHistory[i]) {
          sceneHistory.splice(i, 1);
          break;
        }
      }

      // Add back the sceneKey to the front of the History stack.
      return {
        currentSceneIndex: this.getSceneIndex(sceneKey, prev.sceneDictionary),
        sceneHistory: sceneHistory.concat([sceneKey]),
      };
    });
  };

  /**
   * Pops the history entries by n screens.
   *
   * @param n number of history entries to pop.
   */
  popHistoryByN(n: number) {
    this.setState((prev) => {
      const k = Math.min(n, prev.sceneHistory.length - 1);
      if (k <= 0) {
        return null;
      }
      const sceneHistory = [...prev.sceneHistory];
      sceneHistory.splice(sceneHistory.length - k, k);
      return {
        currentSceneIndex: this.getSceneIndex(
          sceneHistory[sceneHistory.length - 1],
          prev.sceneDictionary
        ),
        sceneHistory,
      };
    });
  }

  /**
   * Gets the index of a scene by the scene tag.
   *
   * @param sceneTag tag of the scene
   * @returns the index of the scene
   */
  getSceneIndex = (
    sceneTag: string,
    sceneDictionary = this.state.sceneDictionary
  ) => {
    let i = 0;
    for (const sceneKey in sceneDictionary) {
      if (sceneTag == sceneDictionary[sceneKey].tag) {
        return i;
      }
      i++;
    }
    // Unable to find the given sceneTag, return -1
    return -1;
  };

  /**
   * [iOS Only]
   *
   * Resets the tracking of the AR session.
   *
   * @param resetTracking - determines if the tracking should be reset.
   * @param removeAnchors - determines if the existing anchors should be removed too.
   */
  _resetARSession = (resetTracking: any, removeAnchors: any) => {
    // ARCore has no reset: the Android bridge and session accept the call and do nothing
    if (Platform.OS === "android") {
      warnUnsupported("resetARSession", "Android", "ARCore cannot reset a running session.");
      return;
    }
    ViroARSceneNavigatorModule.resetARSession(
      findNodeHandle(this._component),
      resetTracking,
      removeAnchors
    );
  };

  /**
   * [iOS/ARKit 1.5+ Only]
   *
   * Allows the developer to offset the current world orgin
   * by the given transformation matrix. ie. if this is called twice with the
   * position [0, 0, 1], then current world origin will be at [0, 0, 2] from its
   * initial position (it's additive, not meant to replace the existing origin)
   *
   * @param worldOrigin - a dictionary that can contain a `position` and `rotation` key with an
   *  array containing 3 floats (note: rotation is in degrees).
   */
  _setWorldOrigin = (worldOrigin: ViroWorldOrigin) => {
    if (Platform.OS === "android") {
      warnUnsupported("setWorldOrigin", "Android", "ARCore has no equivalent of ARKit's setWorldOrigin.");
      return;
    }
    ViroARSceneNavigatorModule.setWorldOrigin(
      findNodeHandle(this._component),
      worldOrigin
    );
  };

  /**
   * Host a local anchor to the cloud for cross-platform sharing.
   *
   * The anchor must already exist in the AR session (e.g., created from a hit test
   * or plane detection). Once hosted, the returned cloudAnchorId can be shared
   * with other devices to resolve the same anchor.
   *
   * @param anchorId - The local anchor ID to host (from ViroAnchor.anchorId)
   * @param ttlDays - Time-to-live in days (1-365). Default: 1 day.
   *                  Note: TTL > 1 requires keyless authorization on Google Cloud.
   * @returns Promise resolving to the hosting result with cloudAnchorId
   */
  /**
   * Records this AR session (video + IMU + tracked pose) to local storage — see
   * ViroWorkspace/plans/viro-ar-recording-playback-plan.md for the format. This is for
   * offline analysis/replay; there is no in-app playback of a recording. Not to be confused
   * with startVideoRecording, which captures the rendered screen only.
   *
   * @param outputDir - A directory that will contain video.mp4 + session.jsonl. Created if
   *                    it doesn't exist.
   * @param options - `depth` (default false) also records the device's depth under
   *                  `outputDir/depth/`, one frame every 100 ms, with a `depth` line per frame in
   *                  session.jsonl. It takes effect only if the navigator was mounted with
   *                  `depthCaptureEnabled` on a device that measures depth (iOS with LiDAR,
   *                  Android with the ARCore Depth API); otherwise the recording is made
   *                  without depth and its header says `"depth": false`. A recording with
   *                  more than about 54 minutes of depth cannot be uploaded: it holds two
   *                  files per frame and the upload zip takes at most 65535 entries.
   * @returns Promise resolving to { success: boolean, error?: string }.
   */
  _startRecording = async (
    outputDir: string,
    options?: ViroRecordingOptions
  ) => {
    // The options go through their own native method (the bridge checks argument counts), and
    // only a call that sets one uses it, so a plain call also works on a binary without it.
    const nativeOptions: { [key: string]: boolean | number | string } = {};
    if (options?.depth === true) nativeOptions.depth = true;
    if (typeof options?.maxExposure === "number" && options.maxExposure > 0) {
      nativeOptions.maxExposure = options.maxExposure;
    }
    if (options?.torch === true) nativeOptions.torch = true;
    if (options?.codec === "hevc") nativeOptions.codec = "hevc";
    if (typeof options?.bitrate === "number" && options.bitrate > 0) {
      nativeOptions.bitrate = Math.round(options.bitrate);
    }
    if (options?.stills === true) nativeOptions.stills = true;
    this._recordingNodeHandle = null;
    const nodeHandle = findNodeHandle(this._component);
    const result =
      Object.keys(nativeOptions).length > 0 &&
      NativeModules.VRTARSceneNavigatorModule?.startRecordingWithOptions != null
        ? await ViroARSceneNavigatorModule.startRecordingWithOptions(
            nodeHandle,
            outputDir,
            nativeOptions
          )
        : await ViroARSceneNavigatorModule.startRecording(nodeHandle, outputDir);
    if (result?.success) {
      this._recordingNodeHandle = nodeHandle ?? null;
    }
    return result;
  };

  /**
   * Stops the recording started by startRecording and finalizes video.mp4 + session.jsonl.
   *
   * @returns Promise resolving once every file is complete, to what was written: frame,
   *          depth frame and GPS fix counts, the duration, and the total size when known.
   *          `success` is false, with an `error`, when nothing was recording or a file could
   *          not be finished.
   */
  _scanCapture = new ViroScanCapture({
    startRecording: (dir, options) => this._startRecording(dir, options),
    stopRecording: () => this._stopRecording(),
  });

  /**
   * Starts a ReactVision Scan capture: a session recording made for ViroScan,
   * in room mode (walk through the space) or object mode (walk around the
   * object). Stops by itself after `maxDurationS` (default 180).
   */
  _startScanCapture = async (outputDir: string, options?: ViroScanCaptureOptions) =>
    this._scanCapture.start(outputDir, options);

  /**
   * Stops the scan capture and finishes its files. `path` is the directory to
   * zip and upload to ViroScan, with `measure` as the job's measure option.
   */
  _stopScanCapture = async (): Promise<ViroScanCaptureResult> => this._scanCapture.stop();

  _stopRecording = async (): Promise<ViroRecordingResult> => {
    const nodeHandle = findNodeHandle(this._component) ?? this._recordingNodeHandle;
    this._recordingNodeHandle = null;
    const result: ViroRecordingResult | null | undefined =
      nodeHandle == null
        ? { success: false, error: "Not recording", durationSec: 0, frames: 0, depthFrames: 0, gpsFixes: 0 }
        : await ViroARSceneNavigatorModule.stopRecording(nodeHandle);
    return (
      result ?? {
        success: false,
        error: "stopRecording is not available on this platform",
        durationSec: 0,
        frames: 0,
        depthFrames: 0,
        gpsFixes: 0,
      }
    );
  };

  /**
   * Whether this device can record the AR session with `startRecording`, and with
   * `{ depth: true }`, also record depth (iOS with LiDAR, Android with the ARCore Depth API).
   * On Android both answers are false until the AR session has started, so ask
   * after the first tracking update. On iOS, `{ depth: true }` answers whether the
   * device has LiDAR, not whether the session is delivering scene depth: depth is
   * recorded only when `depthCaptureEnabled` is set on the navigator, and otherwise
   * the recording has none, and its header says so.
   */
  _isRecordingSupported = async (
    options?: ViroRecordingOptions
  ): Promise<boolean> => {
    const nodeHandle = findNodeHandle(this._component);
    if (
      !nodeHandle ||
      NativeModules.VRTARSceneNavigatorModule?.isRecordingSupported == null
    ) {
      return false;
    }
    const supported = await ViroARSceneNavigatorModule.isRecordingSupported(
      nodeHandle,
      { depth: options?.depth === true }
    );
    return supported === true;
  };

  /**
   * The current recording state. Both bridges answer in the same vocabulary; see
   * {@link ViroRecordingStatus}.
   */
  _getRecordingStatus = async (): Promise<ViroRecordingStatus> => {
    return await ViroARSceneNavigatorModule.getRecordingStatus(
      findNodeHandle(this._component)
    );
  };

  /**
   * The camera's conditions for a scan at the last frame: exposure, light, tracking,
   * turning speed and the motion blur it gives. Updated every frame, recording or not, so
   * a scan screen can poll it (a few times a second is enough) and tell the user to add
   * light or move slower. See {@link ViroCaptureConditions}.
   */
  _getCaptureConditions = async (): Promise<ViroCaptureConditions> => {
    if (NativeModules.VRTARSceneNavigatorModule?.getCaptureConditions == null) {
      return { valid: false };
    }
    return await ViroARSceneNavigatorModule.getCaptureConditions(
      findNodeHandle(this._component)
    );
  };

  _hostCloudAnchor = async (
    anchorId: string,
    ttlDays: number = 1
  ): Promise<ViroHostCloudAnchorResult> => {
    const result: ViroHostCloudAnchorResult =
      await ViroARSceneNavigatorModule.hostCloudAnchor(
        findNodeHandle(this._component),
        anchorId,
        Math.max(1, Math.min(365, ttlDays)) // Clamp to valid range
      );
    return withHostDiagnostics(result, await this._getScanDiagnostics());
  };

  /**
   * Resolve a cloud anchor by its ID.
   *
   * Once resolved, the anchor will be added to the AR session and can be used
   * to place virtual content at the same real-world location as the original
   * hosted anchor (even on a different device).
   *
   * @param cloudAnchorId - The cloud anchor ID to resolve (from hostCloudAnchor result)
   * @returns Promise resolving to the anchor data
   */
  _resolveCloudAnchor = async (
    cloudAnchorId: string
  ): Promise<ViroResolveCloudAnchorResult> => {
    return await ViroARSceneNavigatorModule.resolveCloudAnchor(
      findNodeHandle(this._component),
      cloudAnchorId
    );
  };

  /**
   * Progress of a resolve in flight. `active` is false when none is running.
   *
   * Poll it: resolving a cloud anchor is multi-frame SIFT matching over a 30
   * second window, and `resolveCloudAnchor()` says nothing until it ends. The
   * `message` distinguishes the states that matter — downloading the anchor,
   * looking for it, and having seen it once while it waits for a second
   * consistent match.
   */
  _getCloudAnchorStatus = async (): Promise<ViroCloudAnchorStatus> => {
    return await ViroARSceneNavigatorModule.getCloudAnchorStatus(
      findNodeHandle(this._component)
    );
  };

  /**
   * Cancel all pending cloud anchor operations.
   * Use this when exiting a scene or when cloud operations are no longer needed.
   */
  _cancelCloudAnchorOperations = () => {
    ViroARSceneNavigatorModule.cancelCloudAnchorOperations(
      findNodeHandle(this._component)
    );
  };

  /**
   * Begin a room/building-scale scan that defines its own location frame,
   * independent of any placed anchor (WS-A). Call this before walking the
   * space, then call finishScan() when done. Unlike hostCloudAnchor(), this
   * does not require tapping/placing an anchor first.
   */
  _startScan = () => {
    ViroARSceneNavigatorModule.rvStartScan(findNodeHandle(this._component));
  };

  /**
   * Finish a scan started with startScan() and host it to the cloud. Same
   * pipeline as hostCloudAnchor(), but positions content in the scan's own
   * location frame instead of relative to a placed anchor.
   *
   * @param ttlDays - Time-to-live in days (1-365)
   * @returns Promise resolving to the hosting result with cloudAnchorId
   */
  _finishScan = async (
    ttlDays: number = 1
  ): Promise<ViroFinishScanResult> => {
    const nodeHandle = findNodeHandle(this._component);
    const result: ViroFinishScanResult =
      await ViroARSceneNavigatorModule.rvFinishScan(
        nodeHandle,
        Math.max(1, Math.min(365, ttlDays)) // Clamp to valid range
      );

    // A failure arrives as a sentence, which is all a person needs and not enough for an app to
    // say what to do differently. The numbers the gate compared are attached here so a caller can
    // tell "walk to more positions" from "there was nothing to see".
    if (!result?.success) {
      return withScanDiagnostics(result, await this._getScanDiagnostics());
    }
    return result;
  };

  /**
   * How the scan in progress is doing.
   *
   * Cheap enough to poll on a timer while someone walks a room: the renderer reads the keyframe
   * buffer's camera poses and triangulates nothing.
   */
  _getScanStatus = async (): Promise<ViroScanStatus> => {
    try {
      return parseScanStatus(
        await ViroARSceneNavigatorModule.rvGetScanStatus(findNodeHandle(this._component))
      );
    } catch (error) {
      return { available: false, error: String(error) };
    }
  };

  /**
   * Loads a `.rvmap` downloaded with ViroVPSMapDownload's fetchMapBytes()
   * for continuous localisation against the live camera. Bytes cross the RN
   * bridge base64-encoded (the same transport StreamingAudioManager.
   * pushSamples() uses for binary payloads); this encodes them, so callers
   * pass the raw bytes fetchMapBytes() already returns.
   *
   * Only one map can be loaded at a time; loading a new one replaces
   * whatever was loaded before. Call unloadVPSMap() to stop matching
   * against it. See getVPSLocalization() for the per-frame result this
   * feeds, polled rather than pushed. `<ViroVPS>` wraps this, the unload and
   * the polling into startTracking()/stopTracking() with onLocalized and
   * onTrackingState callbacks.
   *
   * A load is not applied when loadVPSMap(), or an unloadVPSMap() that
   * runs, was called after it, even when the native side finishes them out
   * of order; it then resolves `success: false`. `load` is your number for
   * this load, for unloadVPSMap(load). Leave it out (0) when you do not
   * unload by number.
   */
  _loadVPSMap = async (
    rvmapBytes: Uint8Array,
    load: number = 0
  ): Promise<ViroVPSMapLoadResult> => {
    try {
      return parseVPSMapLoadResult(
        await ViroARSceneNavigatorModule.rvLoadVPSMap(
          findNodeHandle(this._component),
          bytesToBase64(rvmapBytes),
          load
        )
      );
    } catch (error) {
      return { success: false, error: String(error) };
    }
  };

  /**
   * Drops whatever loadVPSMap() loaded. Per-frame matching against it becomes a no-op.
   * With `load`, only when that is the number of the newest loadVPSMap() call: an unload
   * meant for a load that a newer one replaced does nothing. Without it, always.
   */
  _unloadVPSMap = (load: number = 0) => {
    ViroARSceneNavigatorModule.rvUnloadVPSMap(findNodeHandle(this._component), load);
  };

  /**
   * Starts VPS server mode: the backend localises camera frames
   * (`localiseFrameOnServer()`) instead of the device matching a downloaded
   * map, and its answers come back through reportVPSServerFix(). Unloads any
   * map; unloadVPSMap() ends the session. `load` numbers it as loadVPSMap()'s.
   */
  _startVPSServerSession = async (load: number = 0): Promise<ViroVPSMapLoadResult> => {
    try {
      return parseVPSMapLoadResult(
        await ViroARSceneNavigatorModule.rvStartVPSServerSession(findNodeHandle(this._component), load)
      );
    } catch (error) {
      return { success: false, error: String(error) };
    }
  };

  /**
   * One server-mode fix: `worldFromCamera` as captureVPSQueryFrame() returned it
   * with the frame, and the backend's `T_map_cam` for that frame (16 numbers,
   * row-major). Feeds the same fuser a downloaded map does; it converges once
   * two fixes agree.
   */
  _reportVPSServerFix = async (
    worldFromCamera: number[],
    mapFromCamera: number[],
    inliers: number = 0
  ): Promise<ViroVPSMapLoadResult> => {
    try {
      return parseVPSMapLoadResult(
        await ViroARSceneNavigatorModule.rvReportVPSServerFix(
          findNodeHandle(this._component),
          worldFromCamera,
          mapFromCamera,
          inliers
        )
      );
    } catch (error) {
      return { success: false, error: String(error) };
    }
  };

  /**
   * Loads the VPS location's mesh (the backend's `world_mesh`, an RVWM file in
   * the map's frame; ViroVPSMapDownload's fetchWorldMeshBytes()) for occlusion
   * and/or physics against the real place. It stays hidden until VPS
   * localisation converges, then follows the map's transform every frame, so
   * it moves with each correction. Independent of `worldMeshEnabled` and of
   * depth hardware. Replaces any mesh loaded before. `<ViroVPS worldMesh>`
   * does this for you. `load` works as for loadVPSMap(), counted separately.
   */
  _loadVPSMapMesh = async (
    rvwmBytes: Uint8Array,
    options: { occlusion?: boolean; physics?: boolean } = {},
    load: number = 0
  ): Promise<ViroVPSMapLoadResult> => {
    try {
      return parseVPSMapLoadResult(
        await ViroARSceneNavigatorModule.rvLoadVPSMapMesh(
          findNodeHandle(this._component),
          bytesToBase64(rvwmBytes),
          options.occlusion ?? true,
          options.physics ?? true,
          load
        )
      );
    } catch (error) {
      return { success: false, error: String(error) };
    }
  };

  /** Removes the mesh loadVPSMapMesh() loaded; `load` works as for unloadVPSMap(). */
  _unloadVPSMapMesh = (load: number = 0) => {
    ViroARSceneNavigatorModule.rvUnloadVPSMapMesh(findNodeHandle(this._component), load);
  };

  /**
   * One camera image for a VPS visual query (`queryLocationsByImage()`): the
   * latest AR frame's luma plane as a base64 JPEG, sensor-native orientation,
   * longest side at most `maxSide` pixels, with the intrinsics of that image.
   * `<ViroVPS>` uses it to find a location without GPS.
   */
  _captureVPSQueryFrame = async (maxSide: number = 1280): Promise<ViroVPSQueryFrameResult> => {
    try {
      return parseVPSQueryFrame(
        await ViroARSceneNavigatorModule.rvCaptureVPSQueryFrame(findNodeHandle(this._component), maxSide)
      );
    } catch (error) {
      return { success: false, error: String(error) };
    }
  };

  /**
   * The AR camera's focal length and principal point, in pixels of the camera
   * image, with that image's size; see {@link ViroCameraIntrinsicsResult}. To
   * use them with an image scaled to another width, multiply them by the same
   * factor.
   *
   * Focus moves the focal length a little, so read it when it is needed. Answers
   * `success: false` when the camera gives no frame within about a second, and on
   * headsets. iOS and Android.
   */
  _getCameraIntrinsics = async (): Promise<ViroCameraIntrinsicsResult> => {
    try {
      return parseCameraIntrinsics(
        await ViroARSceneNavigatorModule.getCameraIntrinsics(findNodeHandle(this._component))
      );
    } catch (error) {
      return { success: false, error: String(error) };
    }
  };

  /**
   * Enlarges the camera image and the scene over it around the center of the screen, 1
   * (not at all) to 10 times; call it from a button or a pinch. Taps, hit tests and
   * occlusion follow it. The image is cropped, not taken with another lens, so it gets
   * softer, and tracking and the sizes in the scene stay as they are. iOS and Android;
   * headsets answer `success: false`. In a scene without AR, change `fieldOfView` of a
   * `ViroCamera` instead.
   */
  _setCameraZoom = async (zoom: number): Promise<ViroCameraZoomResult> => {
    try {
      const raw = await ViroARSceneNavigatorModule.setCameraZoom(
        findNodeHandle(this._component),
        Number.isFinite(zoom) ? zoom : 1
      );
      const result = typeof raw === "string" ? JSON.parse(raw) : raw;
      return result?.success
        ? { success: true, zoom: result.zoom }
        : { success: false, error: String(result?.error ?? "Could not change the zoom") };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  };

  /**
   * One image of the AR camera, without the scene, with its intrinsics and the
   * camera's pose when it was taken; see {@link ViroCameraFrame}. By default a JPEG
   * file in the app's cache folder. iOS and Android; headsets answer `success: false`.
   */
  _captureCameraFrame = async (options?: ViroCameraFrameOptions): Promise<ViroCameraFrameResult> => {
    try {
      return parseCameraFrame(
        await ViroARSceneNavigatorModule.captureCameraFrame(
          findNodeHandle(this._component),
          cameraFrameOptions(options)
        )
      );
    } catch (error) {
      return { success: false, error: String(error) };
    }
  };

  /**
   * Hands the AR camera's images to `onFrame`, for reading text or codes, or a model of
   * your own: `fps` a second at most (5 by default, up to 30), as base64 JPEGs of 640
   * pixels unless the options say otherwise. The next one is taken once `onFrame` is
   * done, its Promise included. Returns the function that stops it; unmounting the
   * navigator stops it too. iOS and Android.
   */
  _startCameraFrames = (
    options: ViroCameraFramesOptions,
    onFrame: (frame: ViroCameraFrame) => void | Promise<void>,
    onError?: (error: string) => void
  ): (() => void) => {
    const stopFrames = runCameraFrames(this._captureCameraFrame, options ?? {}, onFrame, onError);
    const stop = () => {
      this._cameraFrameStops.delete(stop);
      stopFrames();
    };
    this._cameraFrameStops.add(stop);
    return stop;
  };
  _cameraFrameStops = new Set<() => void>();

  /**
   * Turns the camera's torch on or off while AR runs. It stays as set until it is
   * changed or the navigator unmounts, also when the app comes back from the
   * background. The phone turns it off by itself when it gets hot.
   *
   * Answers `success: false` with the reason on a device without a torch, with the
   * front camera, before the AR session starts and on headsets. On Android the
   * camera image stops for a moment. iOS 16 and later, and Android.
   */
  _setTorchEnabled = async (enabled: boolean): Promise<ViroTorchResult> => {
    try {
      const raw = await ViroARSceneNavigatorModule.setTorchEnabled(
        findNodeHandle(this._component),
        !!enabled
      );
      const result = typeof raw === "string" ? JSON.parse(raw) : raw;
      return result?.success
        ? { success: true }
        : { success: false, error: String(result?.error ?? "Could not change the torch") };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  };

  /**
   * The latest continuous VPS localisation result against the map loaded
   * with loadVPSMap(), as of this call — poll it on a timer while a map is
   * loaded. `renderPose` (once `converged` is true) is the smoothed
   * map-relative pose to apply to content; see {@link ViroVPSLocalizationResult}.
   */
  _getVPSLocalization = async (): Promise<ViroVPSLocalizationResult> => {
    try {
      return parseVPSLocalization(
        await ViroARSceneNavigatorModule.rvGetVPSLocalization(findNodeHandle(this._component))
      );
    } catch (error) {
      return { available: false, error: String(error) };
    }
  };

  /**
   * Clears the world mesh, so the next scan starts from an empty room rather than carrying the
   * last one into it.
   *
   * On the accumulating sources — `"depth"` and `"monocular"` — this empties the fused room. On a
   * LiDAR device ARKit owns the accumulation: the mesh is cleared until ARKit's next mesh-anchor
   * update brings it back, so a snapshot taken in between finds no mesh.
   *
   * Resolves false if the navigator is not mounted, or on a build whose native code predates this
   * method. True means the request reached a mounted navigator, not that a mesh existed to clear:
   * read `getWorldMeshStats()` for that.
   */
  _resetWorldMesh = async (): Promise<boolean> => {
    try {
      return Boolean(
        await ViroARSceneNavigatorModule.rvResetWorldMesh(findNodeHandle(this._component))
      );
    } catch {
      return false;
    }
  };

  /**
   * Whether a world mesh exists and how big it is.
   *
   * Poll this rather than relying on the `onWorldMeshUpdated` prop, which never fires — see
   * {@link ViroWorldMeshStatsResult}. `snapshotWorldMeshToFile()` needs a non-zero `vertexCount`,
   * the mesh takes a few seconds of looking around to accumulate after `worldMeshEnabled` goes
   * true, so this is how a caller knows when the snapshot is worth attempting.
   */
  _getWorldMeshStats = async (): Promise<ViroWorldMeshStatsResult> => {
    try {
      return parseWorldMeshStats(
        await ViroARSceneNavigatorModule.rvGetWorldMeshStats(findNodeHandle(this._component))
      );
    } catch (error) {
      return { available: false, reason: String(error) };
    }
  };

  /** The measurements behind the last host, scan-based or anchor-placed, pass or fail. */
  _getScanDiagnostics = async (): Promise<ViroScanDiagnostics> => {
    // Android queues this read until the AR session is ready and drops it when the scene is
    // torn down, so a host result awaiting it must not wait forever.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const json = await Promise.race([
        ViroARSceneNavigatorModule.rvGetScanDiagnostics(findNodeHandle(this._component)),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), SCAN_DIAGNOSTICS_TIMEOUT_MS);
        }),
      ]);
      return parseScanDiagnostics(json);
    } catch {
      return { valid: false };
    } finally {
      clearTimeout(timer);
    }
  };

  /**
   * Zips and uploads a ViroReact AR recording (startRecording()/
   * stopRecording()'s session.jsonl + video.mp4, not a SensorRecorder
   * capture) for VPS processing. Call this after stopRecording() has
   * resolved, passing the same outputDir.
   *
   * Zipping and the upload run natively, stream from disk and keep going in
   * the background; see ViroVPSScanUpload.ts. With no `options`, the scan goes
   * to the app's own Studio project. `options.scanId` resumes a failed upload
   * into the scan it created (the error's `scanId`).
   */
  _uploadScanRecording = async (
    target: ViroVPSScanTarget,
    outputDir: string,
    options?: ViroVPSScanUploadOptions
  ): Promise<ViroVPSScan> => {
    return await vpsUploadScanRecording(target, outputDir, options);
  };

  /**
   * CL-H: establish a platform-native shared coordinate frame and publish it to
   * `groupId` for other devices in the room to join. Quest only.
   *
   * Distinct from a cloud anchor: nothing is uploaded, nothing is relocalised
   * from camera imagery, and no API key is involved. `groupId` is a UUID the
   * app picks, and it doubles as the co-location room key.
   */
  _rvCreateSharedFrame = async (groupId: string): Promise<ViroSharedFrameResult> => {
    // the iOS bridge has no shared frames: answer as the Android one does off Quest
    if (typeof ViroARSceneNavigatorModule.rvCreateSharedFrame !== "function") {
      return { success: false, error: SHARED_FRAME_UNSUPPORTED };
    }
    return await ViroARSceneNavigatorModule.rvCreateSharedFrame(
      findNodeHandle(this._component),
      groupId
    );
  };

  /** CL-H: recover a shared frame another device published to `groupId`. */
  _rvJoinSharedFrame = async (groupId: string): Promise<ViroSharedFrameResult> => {
    if (typeof ViroARSceneNavigatorModule.rvJoinSharedFrame !== "function") {
      return { success: false, error: SHARED_FRAME_UNSUPPORTED };
    }
    return await ViroARSceneNavigatorModule.rvJoinSharedFrame(
      findNodeHandle(this._component),
      groupId
    );
  };

  /**
   * Serialize the current world mesh (from ARWorldMesh / depth sensing) to a
   * local cache file (WS-C). Pass the returned filePath straight into
   * rvUploadAsset(), then rvAttachAssetToCloudAnchor() to persist it on a
   * cloud anchor hosted via finishScan().
   *
   * @param locationTransform - The `locationTransform` returned by finishScan()'s
   *        success result. Required — there is no placed anchor to derive a
   *        transform from for a finishScan()-hosted mesh.
   * @returns Promise resolving to the snapshot result with filePath
   */
  _snapshotWorldMeshToFile = async (
    locationTransform: string
  ): Promise<ViroWorldMeshSnapshotResult> => {
    // Refused here rather than sent on. The transform is what puts the mesh in the scan's frame,
    // and the only source of one is a finishScan() that succeeded — so a missing value means the
    // caller is ahead of itself, and saying that beats a native failure about a malformed string.
    if (!isLocationTransform(locationTransform)) {
      return {
        success: false,
        error:
          "snapshotWorldMeshToFile needs the locationTransform returned by finishScan(). " +
          "Host a scan first.",
      } as ViroWorldMeshSnapshotResult;
    }
    return await ViroARSceneNavigatorModule.rvSnapshotWorldMeshToFile(
      findNodeHandle(this._component),
      locationTransform
    );
  };

  /**
   * Load a mesh snapshot downloaded from a resolved cloud anchor's mesh
   * asset and attach it for physics collision + visual occlusion (WS-C).
   * Requires `worldMeshEnabled` to be true on this navigator's AR scene.
   *
   * The app is responsible for downloading the asset's `fileUrl` (from
   * `rvGetCloudAnchor()`'s `assets`) to a local file itself — pass that
   * local path here, not the remote URL.
   *
   * @param filePath - Local path to the downloaded mesh snapshot bytes.
   * @param resolvedTransform - `result.anchor.resolvedTransform` from
   *        `resolveCloudAnchor()`'s success result.
   * @returns Promise resolving to the load result
   */
  _loadWorldMeshFromFile = async (
    filePath: string,
    resolvedTransform: string
  ): Promise<ViroWorldMeshLoadResult> => {
    // Same reasoning as the snapshot: without the frame the mesh was written in, it loads
    // somewhere arbitrary. A resolved anchor supplies it; so does the scan that hosted it.
    if (!filePath || !isLocationTransform(resolvedTransform)) {
      return {
        success: false,
        error:
          "loadWorldMeshFromFile needs a file path and the transform of the frame the mesh " +
          "was written in — from a resolved anchor, or from the finishScan() that hosted it.",
      } as ViroWorldMeshLoadResult;
    }
    return await ViroARSceneNavigatorModule.rvLoadWorldMeshFromFile(
      findNodeHandle(this._component),
      filePath,
      resolvedTransform
    );
  };

  // ===========================================================================
  // Geospatial API Methods
  // ===========================================================================

  /**
   * Check if geospatial mode is supported on this device.
   *
   * @returns Promise resolving to support status
   */
  _isGeospatialModeSupported =
    async (): Promise<ViroGeospatialSupportResult> => {
      return await ViroARSceneNavigatorModule.isGeospatialModeSupported(
        findNodeHandle(this._component)
      );
    };

  /**
   * Check if only approximate location is granted (iOS 14+ "Precise
   * Location" off, or Android's ACCESS_COARSE_LOCATION without
   * ACCESS_FINE_LOCATION). When true, geospatial tracking will never
   * converge — show the user an explicit error instead of waiting (WS-D).
   *
   * @returns Promise resolving to the reduced-accuracy status
   */
  _isLocationAccuracyReduced =
    async (): Promise<ViroLocationAccuracyResult> => {
      return await ViroARSceneNavigatorModule.isLocationAccuracyReduced(
        findNodeHandle(this._component)
      );
    };

  /**
   * Enable or disable geospatial mode.
   * When enabled, the session will track the device's position relative to the Earth.
   *
   * @param enabled - Whether to enable geospatial mode
   */
  _setGeospatialModeEnabled = (enabled: boolean) => {
    ViroARSceneNavigatorModule.setGeospatialModeEnabled(
      findNodeHandle(this._component),
      enabled
    );
  };

  /**
   * Get the current Earth tracking state.
   *
   * @returns Promise resolving to the current tracking state
   */
  _getEarthTrackingState = async (): Promise<ViroEarthTrackingStateResult> => {
    return await ViroARSceneNavigatorModule.getEarthTrackingState(
      findNodeHandle(this._component)
    );
  };

  /**
   * Get the camera's current geospatial pose (latitude, longitude, altitude, etc.)
   *
   * @returns Promise resolving to the camera's geospatial pose
   */
  _getCameraGeospatialPose = async (): Promise<ViroGeospatialPoseResult> => {
    return await ViroARSceneNavigatorModule.getCameraGeospatialPose(
      findNodeHandle(this._component)
    );
  };

  /**
   * Check VPS (Visual Positioning System) availability at a specific location.
   * VPS provides enhanced accuracy in supported locations.
   *
   * @param latitude - Latitude in degrees
   * @param longitude - Longitude in degrees
   * @returns Promise resolving to VPS availability status
   */
  _checkVPSAvailability = async (
    latitude: number,
    longitude: number
  ): Promise<ViroVPSAvailabilityResult> => {
    return await ViroARSceneNavigatorModule.checkVPSAvailability(
      findNodeHandle(this._component),
      latitude,
      longitude
    );
  };

  /**
   * Create a WGS84 geospatial anchor at the specified location.
   * The anchor is positioned using absolute coordinates on the WGS84 ellipsoid.
   *
   * @param latitude - Latitude in degrees
   * @param longitude - Longitude in degrees
   * @param altitude - Altitude in meters above the WGS84 ellipsoid
   * @param quaternion - Orientation quaternion [x, y, z, w] in EUS frame (optional, defaults to facing north)
   * @returns Promise resolving to the created anchor
   */
  _createGeospatialAnchor = async (
    latitude: number,
    longitude: number,
    altitude: number,
    quaternion?: ViroQuaternion
  ): Promise<ViroCreateGeospatialAnchorResult> => {
    return await ViroARSceneNavigatorModule.createGeospatialAnchor(
      findNodeHandle(this._component),
      latitude,
      longitude,
      altitude,
      quaternion || [0, 0, 0, 1]
    );
  };

  /**
   * Create a terrain anchor at the specified location.
   * The anchor is positioned relative to the terrain surface.
   *
   * @param latitude - Latitude in degrees
   * @param longitude - Longitude in degrees
   * @param altitudeAboveTerrain - Altitude in meters above terrain
   * @param quaternion - Orientation quaternion [x, y, z, w] in EUS frame (optional)
   * @returns Promise resolving to the created anchor
   */
  _createTerrainAnchor = async (
    latitude: number,
    longitude: number,
    altitudeAboveTerrain: number,
    quaternion?: ViroQuaternion
  ): Promise<ViroCreateGeospatialAnchorResult> => {
    return await ViroARSceneNavigatorModule.createTerrainAnchor(
      findNodeHandle(this._component),
      latitude,
      longitude,
      altitudeAboveTerrain,
      quaternion || [0, 0, 0, 1]
    );
  };

  /**
   * Create a rooftop anchor at the specified location.
   * The anchor is positioned relative to a building rooftop.
   *
   * @param latitude - Latitude in degrees
   * @param longitude - Longitude in degrees
   * @param altitudeAboveRooftop - Altitude in meters above rooftop
   * @param quaternion - Orientation quaternion [x, y, z, w] in EUS frame (optional)
   * @returns Promise resolving to the created anchor
   */
  _createRooftopAnchor = async (
    latitude: number,
    longitude: number,
    altitudeAboveRooftop: number,
    quaternion?: ViroQuaternion
  ): Promise<ViroCreateGeospatialAnchorResult> => {
    return await ViroARSceneNavigatorModule.createRooftopAnchor(
      findNodeHandle(this._component),
      latitude,
      longitude,
      altitudeAboveRooftop,
      quaternion || [0, 0, 0, 1]
    );
  };

  /**
   * Remove a geospatial anchor from the session.
   *
   * @param anchorId - The ID of the anchor to remove
   */
  _removeGeospatialAnchor = (anchorId: string) => {
    ViroARSceneNavigatorModule.removeGeospatialAnchor(
      findNodeHandle(this._component),
      anchorId
    );
  };

  /**
   * ReactVision — save GPS coordinates to the backend and return a cross-device shareable UUID.
   * Does NOT create a local AR anchor — call createGeospatialAnchor separately for AR placement.
   *
   * @param latitude     WGS84 latitude
   * @param longitude    WGS84 longitude
   * @param altitude     Altitude in metres
   * @param altitudeMode "street_level" (default) or "rooftop_level"
   * @returns Promise resolving to { success, anchorId } where anchorId is the platform UUID
   */
  _hostGeospatialAnchor = async (
    latitude: number,
    longitude: number,
    altitude: number,
    altitudeMode?: string
  ): Promise<any> => {
    return await ViroARSceneNavigatorModule.hostGeospatialAnchor(
      findNodeHandle(this._component),
      latitude,
      longitude,
      altitude,
      altitudeMode || "street_level"
    );
  };

  /**
   * ReactVision — fetch GPS coordinates from the backend by platform UUID and create a local AR anchor.
   * Combines rvGetGeospatialAnchor + createGeospatialAnchor into a single call.
   *
   * @param platformUuid UUID returned by hostGeospatialAnchor
   * @param quaternion   Orientation [x, y, z, w] (default identity)
   * @returns Promise resolving to { success, anchor: { anchorId, latitude, longitude, altitude } }
   */
  _resolveGeospatialAnchor = async (
    platformUuid: string,
    quaternion?: ViroQuaternion
  ): Promise<any> => {
    return await ViroARSceneNavigatorModule.resolveGeospatialAnchor(
      findNodeHandle(this._component),
      platformUuid,
      quaternion || [0, 0, 0, 1]
    );
  };

  /**
   * ReactVision — fetch a geospatial anchor record by UUID.
   * Returns the anchor with linked scene asset data (position, rotation, scale, fileUrl).
   */
  _rvGetGeospatialAnchor = async (anchorId: string): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvGetGeospatialAnchor(
      findNodeHandle(this._component),
      anchorId
    );
  };

  /**
   * ReactVision — find geospatial anchors near a GPS location.
   * @param latitude  Centre latitude
   * @param longitude Centre longitude
   * @param radius    Search radius in metres (default 500)
   * @param limit     Max results (default 50)
   */
  _rvFindNearbyGeospatialAnchors = async (
    latitude: number,
    longitude: number,
    radius: number = 500,
    limit: number = 50
  ): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvFindNearbyGeospatialAnchors(
      findNodeHandle(this._component),
      latitude,
      longitude,
      radius,
      limit
    );
  };

  /**
   * ReactVision — update a geospatial anchor (link scene asset, scene, or rename).
   * Pass null/empty string to leave a field unchanged.
   */
  _rvUpdateGeospatialAnchor = async (
    anchorId: string,
    sceneAssetId?: string,
    sceneId?: string,
    name?: string,
    userAssetId?: string
  ): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvUpdateGeospatialAnchor(
      findNodeHandle(this._component),
      anchorId,
      sceneAssetId ?? "",
      sceneId ?? "",
      name ?? "",
      userAssetId ?? ""
    );
  };

  _rvUploadAsset = async (
    filePath: string,
    assetType: string,
    fileName: string,
    appUserId?: string
  ): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvUploadAsset(
      findNodeHandle(this._component),
      filePath,
      assetType,
      fileName,
      appUserId ?? ""
    );
  };

  /**
   * ReactVision — permanently delete a geospatial anchor from the backend.
   */
  _rvDeleteGeospatialAnchor = async (anchorId: string): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvDeleteGeospatialAnchor(
      findNodeHandle(this._component),
      anchorId
    );
  };

  _rvListGeospatialAnchors = async (limit: number, offset: number): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvListGeospatialAnchors(
      findNodeHandle(this._component), limit, offset
    );
  };

  // ===========================================================================
  // Cloud Anchor Management API Methods
  // ===========================================================================

  _rvGetCloudAnchor = async (anchorId: string): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvGetCloudAnchor(findNodeHandle(this._component), anchorId);
  };

  _rvListCloudAnchors = async (limit: number, offset: number): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvListCloudAnchors(findNodeHandle(this._component), limit, offset);
  };

  _rvUpdateCloudAnchor = async (
    anchorId: string,
    name: string,
    description: string,
    isPublic: boolean
  ): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvUpdateCloudAnchor(
      findNodeHandle(this._component), anchorId, name, description, isPublic
    );
  };

  _rvDeleteCloudAnchor = async (anchorId: string): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvDeleteCloudAnchor(findNodeHandle(this._component), anchorId);
  };

  _rvFindNearbyCloudAnchors = async (
    latitude: number,
    longitude: number,
    radius: number,
    limit: number
  ): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvFindNearbyCloudAnchors(
      findNodeHandle(this._component), latitude, longitude, radius, limit
    );
  };

  _rvGetProject = async (): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvGetProject(findNodeHandle(this._component));
  };

  _rvGetScene = async (sceneId: string): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvGetScene(
      findNodeHandle(this._component), sceneId
    );
  };

  _rvGetSceneAssets = async (sceneId: string): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvGetSceneAssets(
      findNodeHandle(this._component), sceneId
    );
  };

  _rvAttachAssetToCloudAnchor = async (
    anchorId: string,
    fileUrl: string,
    fileSize: number,
    name: string,
    assetType: string,
    externalUserId: string
  ): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvAttachAssetToCloudAnchor(
      findNodeHandle(this._component), anchorId, fileUrl, fileSize, name, assetType, externalUserId
    );
  };

  _rvRemoveAssetFromCloudAnchor = async (anchorId: string, assetId: string): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvRemoveAssetFromCloudAnchor(
      findNodeHandle(this._component), anchorId, assetId
    );
  };

  _rvTrackCloudAnchorResolution = async (
    anchorId: string,
    success: boolean,
    confidence: number,
    matchCount: number,
    inlierCount: number,
    processingTimeMs: number,
    platform: string,
    externalUserId: string
  ): Promise<any> => {
    return await ViroARSceneNavigatorModule.rvTrackCloudAnchorResolution(
      findNodeHandle(this._component), anchorId, success, confidence, matchCount,
      inlierCount, processingTimeMs, platform, externalUserId
    );
  };

  // ===========================================================================
  // Scene Semantics API Methods
  // ===========================================================================

  /**
   * Check if Scene Semantics mode is supported on this device.
   * Scene Semantics uses ML to classify each pixel in the camera feed
   * into categories like sky, building, tree, road, etc.
   *
   * @returns Promise resolving to support status
   */
  _isSemanticModeSupported = async (): Promise<ViroSemanticSupportResult> => {
    return await ViroARSceneNavigatorModule.isSemanticModeSupported(
      findNodeHandle(this._component)
    );
  };

  /**
   * Enable or disable Scene Semantics mode.
   * When enabled, the session will process each frame to generate
   * semantic labels for each pixel.
   *
   * @param enabled - Whether to enable semantic mode
   */
  _setSemanticModeEnabled = (enabled: boolean) => {
    ViroARSceneNavigatorModule.setSemanticModeEnabled(
      findNodeHandle(this._component),
      enabled
    );
  };

  /**
   * Get the fraction of pixels for each semantic label in the current frame.
   * Returns a dictionary with label names as keys and fractions (0.0-1.0) as values.
   *
   * Available labels: unlabeled, sky, building, tree, road, sidewalk,
   * terrain, structure, object, vehicle, person, water
   *
   * @returns Promise resolving to semantic label fractions
   */
  _getSemanticLabelFractions =
    async (): Promise<ViroSemanticLabelFractionsResult> => {
      return await ViroARSceneNavigatorModule.getSemanticLabelFractions(
        findNodeHandle(this._component)
      );
    };

  /**
   * Copy the current frame's whole depth map, and its confidence map when the
   * source gives one: LiDAR on iOS, the on-device depth model on iOS without
   * LiDAR (or with setPreferMonocularDepth), and the ARCore Depth API on
   * Android. Depth must be running (occlusionMode "depthBased" or depth capture).
   *
   * @returns Promise resolving to the depth map, or success false when the
   * frame has no depth.
   */
  _getDepthMap = async (): Promise<ViroDepthMapResult> => {
    const nodeHandle = findNodeHandle(this._component);
    if (!nodeHandle) {
      return { success: false, error: "Component not mounted" };
    }
    if (typeof ViroARSceneNavigatorModule.getDepthMap !== "function") {
      return { success: false, error: "getDepthMap is not available on this platform" };
    }
    try {
      return decodeDepthMapResult(
        await ViroARSceneNavigatorModule.getDepthMap(nodeHandle)
      );
    } catch (e: any) {
      return { success: false, error: e?.message ?? String(e) };
    }
  };

  /**
   * Get the fraction of pixels for a specific semantic label.
   *
   * @param label - The semantic label name (e.g., "sky", "building", "road")
   * @returns Promise resolving to the fraction of pixels with that label
   */
  _getSemanticLabelFraction = async (
    label: ViroSemanticLabel
  ): Promise<ViroSemanticLabelFractionResult> => {
    return await ViroARSceneNavigatorModule.getSemanticLabelFraction(
      findNodeHandle(this._component),
      label
    );
  };

  // ===========================================================================
  // Monocular Depth Estimation API Methods
  // ===========================================================================

  /**
   * Set whether to prefer monocular depth estimation over LiDAR.
   * When enabled, monocular depth will be used even on devices with LiDAR.
   * Useful for:
   * - Consistency across device types
   * - Testing/comparison purposes
   * - Getting depth estimates beyond LiDAR's ~5m range
   *
   * @param prefer - Whether to prefer monocular depth over LiDAR
   */
  _setPreferMonocularDepth = (prefer: boolean) => {
    const nodeHandle = findNodeHandle(this._component);
    if (!nodeHandle) {
      console.warn(
        "Cannot set monocular depth preference: Component not mounted - ensure ViroARSceneNavigator is rendered and visible"
      );
      return;
    }
    ViroARSceneNavigatorModule.setPreferMonocularDepth(nodeHandle, prefer);
  };

  /**
   * Check if monocular depth is preferred over LiDAR.
   *
   * @returns Promise resolving to preference status
   */
  _isPreferMonocularDepth =
    async (): Promise<ViroMonocularDepthPreferenceResult> => {
      try {
        const nodeHandle = findNodeHandle(this._component);
        if (!nodeHandle) {
          return {
            preferred: false,
            error:
              "Component not mounted - ensure ViroARSceneNavigator is rendered and visible",
          };
        }
        const result =
          await ViroARSceneNavigatorModule.isPreferMonocularDepth(nodeHandle);
        return result;
      } catch (error) {
        return {
          preferred: false,
          error: `Failed to check monocular depth preference: ${error}`,
        };
      }
    };

  // ===========================================================================
  // Debugging & Validation Methods
  // ===========================================================================

  /**
   * Check if depth-based occlusion is supported on this device.
   * Requires:
   * - Android: ARCore 1.18+ with depth support
   * - iOS: Always supported (uses monocular depth + LiDAR)
   *
   * @returns Promise resolving to depth occlusion support status and requirements
   */
  _isDepthOcclusionSupported =
    async (): Promise<ViroDepthOcclusionSupportResult> => {
      try {
        const nodeHandle = findNodeHandle(this._component);
        if (!nodeHandle) {
          return {
            supported: false,
            error:
              "Component not mounted - ensure ViroARSceneNavigator is rendered and visible",
          };
        }
        const result =
          await ViroARSceneNavigatorModule.isDepthOcclusionSupported(
            nodeHandle
          );
        return result;
      } catch (error) {
        return {
          supported: false,
          error: `Failed to check depth occlusion support: ${error}`,
        };
      }
    };

  /**
   * Check geospatial mode setup status and prerequisites.
   * Validates:
   * - Geospatial API support on device
   * - Location services availability
   * - Google Cloud API key configuration (Android)
   *
   * @returns Promise resolving to geospatial setup status with error details
   */
  _getGeospatialSetupStatus =
    async (): Promise<ViroGeospatialSetupStatusResult> => {
      try {
        const nodeHandle = findNodeHandle(this._component);
        if (!nodeHandle) {
          return {
            geospatialSupported: false,
            locationServicesAvailable: false,
            apiKeyConfigured: false,
            error:
              "Component not mounted - ensure ViroARSceneNavigator is rendered and visible",
          };
        }
        const result =
          await ViroARSceneNavigatorModule.getGeospatialSetupStatus(nodeHandle);
        return result;
      } catch (error) {
        return {
          geospatialSupported: false,
          locationServicesAvailable: false,
          apiKeyConfigured: false,
          error: `Failed to check geospatial setup: ${error}`,
        };
      }
    };

  /**
   * Renders the Scene Views in the stack.
   *
   * @returns Array of rendered Scene views.
   */
  _renderSceneStackItems = () => {
    let views = [];
    let i = 0;
    const { sceneDictionary } = this.state;
    for (const scene in sceneDictionary) {
      const Component = sceneDictionary[scene].sceneClass.scene;
      const props = sceneDictionary[scene].sceneClass.passProps;
      const tag = sceneDictionary[scene].tag;
      views.push(
        <ViroARTrackingRelayContext.Provider
          key={tag}
          value={this._trackingRelayFor(tag)}
        >
          <Component
            {...props}
            sceneNavigator={this.sceneNavigator}
            arSceneNavigator={this.arSceneNavigator}
          />
        </ViroARTrackingRelayContext.Provider>
      );
      i++;
    }
    return views;
  };

  // One function per scene tag while the scene is mounted, so the context value never changes.
  _trackingRelays = new Map<
    string,
    (state: ViroTrackingState, reason: ViroTrackingReason) => void
  >();

  _trackingRelayFor = (tag: string) => {
    let relay = this._trackingRelays.get(tag);
    if (!relay) {
      relay = (state: ViroTrackingState, reason: ViroTrackingReason) => {
        if (this.getSceneIndex(tag) === this.state.currentSceneIndex) {
          this.props.onTrackingUpdated?.(state, reason);
        }
      };
      this._trackingRelays.set(tag, relay);
    }
    return relay;
  };

  arSceneNavigator = {
    push: this.push,
    pop: this.pop,
    popN: this.popN,
    jump: this.jump,
    replace: this.replace,
    startVideoRecording: this._startVideoRecording,
    stopVideoRecording: this._stopVideoRecording,
    startRecording: this._startRecording,
    stopRecording: this._stopRecording,
    startScanCapture: this._startScanCapture,
    stopScanCapture: this._stopScanCapture,
    getRecordingStatus: this._getRecordingStatus,
    getCaptureConditions: this._getCaptureConditions,
    isRecordingSupported: this._isRecordingSupported,
    takeScreenshot: this._takeScreenshot,
    // Space Setup is Meta Quest only: resolves { status: "unsupported" }, warning once.
    requestSpaceSetup: unsupportedSpaceSetup,
    resetARSession: this._resetARSession,
    setWorldOrigin: this._setWorldOrigin,
    project: this._project,
    unproject: this._unproject,
    hostCloudAnchor: this._hostCloudAnchor,
    resolveCloudAnchor: this._resolveCloudAnchor,
    getCloudAnchorStatus: this._getCloudAnchorStatus,
    cancelCloudAnchorOperations: this._cancelCloudAnchorOperations,
    startScan: this._startScan,
    finishScan: this._finishScan,
    getScanStatus: this._getScanStatus,
    loadVPSMap: this._loadVPSMap,
    unloadVPSMap: this._unloadVPSMap,
    startVPSServerSession: this._startVPSServerSession,
    reportVPSServerFix: this._reportVPSServerFix,
    loadVPSMapMesh: this._loadVPSMapMesh,
    unloadVPSMapMesh: this._unloadVPSMapMesh,
    captureVPSQueryFrame: this._captureVPSQueryFrame,
    getCameraIntrinsics: this._getCameraIntrinsics,
    setTorchEnabled: this._setTorchEnabled,
    setCameraZoom: this._setCameraZoom,
    captureCameraFrame: this._captureCameraFrame,
    startCameraFrames: this._startCameraFrames,
    getVPSLocalization: this._getVPSLocalization,
    getWorldMeshStats: this._getWorldMeshStats,
    resetWorldMesh: this._resetWorldMesh,
    getScanDiagnostics: this._getScanDiagnostics,
    uploadScanRecording: this._uploadScanRecording,
    rvCreateSharedFrame: this._rvCreateSharedFrame,
    rvJoinSharedFrame: this._rvJoinSharedFrame,
    snapshotWorldMeshToFile: this._snapshotWorldMeshToFile,
    loadWorldMeshFromFile: this._loadWorldMeshFromFile,
    // Geospatial API
    isGeospatialModeSupported: this._isGeospatialModeSupported,
    isLocationAccuracyReduced: this._isLocationAccuracyReduced,
    setGeospatialModeEnabled: this._setGeospatialModeEnabled,
    getEarthTrackingState: this._getEarthTrackingState,
    getCameraGeospatialPose: this._getCameraGeospatialPose,
    checkVPSAvailability: this._checkVPSAvailability,
    createGeospatialAnchor: this._createGeospatialAnchor,
    hostGeospatialAnchor: this._hostGeospatialAnchor,
    resolveGeospatialAnchor: this._resolveGeospatialAnchor,
    createTerrainAnchor: this._createTerrainAnchor,
    createRooftopAnchor: this._createRooftopAnchor,
    removeGeospatialAnchor: this._removeGeospatialAnchor,
    // ReactVision Geospatial CRUD
    rvGetGeospatialAnchor: this._rvGetGeospatialAnchor,
    rvFindNearbyGeospatialAnchors: this._rvFindNearbyGeospatialAnchors,
    rvUpdateGeospatialAnchor: this._rvUpdateGeospatialAnchor,
    rvDeleteGeospatialAnchor: this._rvDeleteGeospatialAnchor,
    rvListGeospatialAnchors: this._rvListGeospatialAnchors,
    // ReactVision Cloud Anchor Management
    rvGetCloudAnchor: this._rvGetCloudAnchor,
    rvListCloudAnchors: this._rvListCloudAnchors,
    rvUpdateCloudAnchor: this._rvUpdateCloudAnchor,
    rvDeleteCloudAnchor: this._rvDeleteCloudAnchor,
    rvFindNearbyCloudAnchors: this._rvFindNearbyCloudAnchors,
    rvAttachAssetToCloudAnchor: this._rvAttachAssetToCloudAnchor,
    rvRemoveAssetFromCloudAnchor: this._rvRemoveAssetFromCloudAnchor,
    rvTrackCloudAnchorResolution: this._rvTrackCloudAnchorResolution,
    rvGetProject: this._rvGetProject,
    rvGetScene: this._rvGetScene,
    rvGetSceneAssets: this._rvGetSceneAssets,
    // Assets API
    rvUploadAsset: this._rvUploadAsset,
    // Scene Semantics API
    isSemanticModeSupported: this._isSemanticModeSupported,
    setSemanticModeEnabled: this._setSemanticModeEnabled,
    getSemanticLabelFractions: this._getSemanticLabelFractions,
    getSemanticLabelFraction: this._getSemanticLabelFraction,
    getDepthMap: this._getDepthMap,
    // Monocular Depth Estimation API
    setPreferMonocularDepth: this._setPreferMonocularDepth,
    isPreferMonocularDepth: this._isPreferMonocularDepth,
    // Debugging & Validation API
    isDepthOcclusionSupported: this._isDepthOcclusionSupported,
    getGeospatialSetupStatus: this._getGeospatialSetupStatus,
    viroAppProps: {} as any,
  };
  sceneNavigator = {
    push: this.push,
    pop: this.pop,
    popN: this.popN,
    jump: this.jump,
    replace: this.replace,
    startVideoRecording: this._startVideoRecording,
    stopVideoRecording: this._stopVideoRecording,
    startRecording: this._startRecording,
    stopRecording: this._stopRecording,
    startScanCapture: this._startScanCapture,
    stopScanCapture: this._stopScanCapture,
    getRecordingStatus: this._getRecordingStatus,
    getCaptureConditions: this._getCaptureConditions,
    isRecordingSupported: this._isRecordingSupported,
    takeScreenshot: this._takeScreenshot,
    // Space Setup is Meta Quest only: resolves { status: "unsupported" }, warning once.
    requestSpaceSetup: unsupportedSpaceSetup,
    resetARSession: this._resetARSession,
    setWorldOrigin: this._setWorldOrigin,
    project: this._project,
    unproject: this._unproject,
    hostCloudAnchor: this._hostCloudAnchor,
    resolveCloudAnchor: this._resolveCloudAnchor,
    getCloudAnchorStatus: this._getCloudAnchorStatus,
    cancelCloudAnchorOperations: this._cancelCloudAnchorOperations,
    startScan: this._startScan,
    finishScan: this._finishScan,
    getScanStatus: this._getScanStatus,
    loadVPSMap: this._loadVPSMap,
    unloadVPSMap: this._unloadVPSMap,
    startVPSServerSession: this._startVPSServerSession,
    reportVPSServerFix: this._reportVPSServerFix,
    loadVPSMapMesh: this._loadVPSMapMesh,
    unloadVPSMapMesh: this._unloadVPSMapMesh,
    captureVPSQueryFrame: this._captureVPSQueryFrame,
    getCameraIntrinsics: this._getCameraIntrinsics,
    setTorchEnabled: this._setTorchEnabled,
    setCameraZoom: this._setCameraZoom,
    captureCameraFrame: this._captureCameraFrame,
    startCameraFrames: this._startCameraFrames,
    getVPSLocalization: this._getVPSLocalization,
    getWorldMeshStats: this._getWorldMeshStats,
    resetWorldMesh: this._resetWorldMesh,
    getScanDiagnostics: this._getScanDiagnostics,
    uploadScanRecording: this._uploadScanRecording,
    rvCreateSharedFrame: this._rvCreateSharedFrame,
    rvJoinSharedFrame: this._rvJoinSharedFrame,
    snapshotWorldMeshToFile: this._snapshotWorldMeshToFile,
    loadWorldMeshFromFile: this._loadWorldMeshFromFile,
    // Geospatial API
    isGeospatialModeSupported: this._isGeospatialModeSupported,
    isLocationAccuracyReduced: this._isLocationAccuracyReduced,
    setGeospatialModeEnabled: this._setGeospatialModeEnabled,
    getEarthTrackingState: this._getEarthTrackingState,
    getCameraGeospatialPose: this._getCameraGeospatialPose,
    checkVPSAvailability: this._checkVPSAvailability,
    createGeospatialAnchor: this._createGeospatialAnchor,
    hostGeospatialAnchor: this._hostGeospatialAnchor,
    resolveGeospatialAnchor: this._resolveGeospatialAnchor,
    createTerrainAnchor: this._createTerrainAnchor,
    createRooftopAnchor: this._createRooftopAnchor,
    removeGeospatialAnchor: this._removeGeospatialAnchor,
    // ReactVision Geospatial CRUD
    rvGetGeospatialAnchor: this._rvGetGeospatialAnchor,
    rvFindNearbyGeospatialAnchors: this._rvFindNearbyGeospatialAnchors,
    rvUpdateGeospatialAnchor: this._rvUpdateGeospatialAnchor,
    rvDeleteGeospatialAnchor: this._rvDeleteGeospatialAnchor,
    rvListGeospatialAnchors: this._rvListGeospatialAnchors,
    // ReactVision Cloud Anchor Management
    rvGetCloudAnchor: this._rvGetCloudAnchor,
    rvListCloudAnchors: this._rvListCloudAnchors,
    rvUpdateCloudAnchor: this._rvUpdateCloudAnchor,
    rvDeleteCloudAnchor: this._rvDeleteCloudAnchor,
    rvFindNearbyCloudAnchors: this._rvFindNearbyCloudAnchors,
    rvAttachAssetToCloudAnchor: this._rvAttachAssetToCloudAnchor,
    rvRemoveAssetFromCloudAnchor: this._rvRemoveAssetFromCloudAnchor,
    rvTrackCloudAnchorResolution: this._rvTrackCloudAnchorResolution,
    rvGetProject: this._rvGetProject,
    rvGetScene: this._rvGetScene,
    rvGetSceneAssets: this._rvGetSceneAssets,
    // Assets API
    rvUploadAsset: this._rvUploadAsset,
    // Scene Semantics API
    isSemanticModeSupported: this._isSemanticModeSupported,
    setSemanticModeEnabled: this._setSemanticModeEnabled,
    getSemanticLabelFractions: this._getSemanticLabelFractions,
    getSemanticLabelFraction: this._getSemanticLabelFraction,
    getDepthMap: this._getDepthMap,
    // Monocular Depth Estimation API
    setPreferMonocularDepth: this._setPreferMonocularDepth,
    isPreferMonocularDepth: this._isPreferMonocularDepth,
    // Debugging & Validation API
    isDepthOcclusionSupported: this._isDepthOcclusionSupported,
    getGeospatialSetupStatus: this._getGeospatialSetupStatus,
    viroAppProps: {} as any,
  };

  render() {
    // Uncomment this line to check for misnamed props
    //checkMisnamedProps("ViroARSceneNavigator", this.props);

    // visionOS ships no AR subsystem: every VROAR* class is excluded from that renderer, so
    // VRTARSceneNavigator has no view manager to mount and reaching it takes the app down rather
    // than rendering nothing. Guarded the same way Quest is, and for the same reason.
    if (isVisionOS) {
      if (!ViroARSceneNavigator._visionOSWarningLogged) {
        console.warn(
          "[Viro] ViroARSceneNavigator is not supported on Apple Vision Pro. " +
            "Use ViroXRSceneNavigator (auto-detects visionOS) or ViroSceneNavigator instead."
        );
        ViroARSceneNavigator._visionOSWarningLogged = true;
      }
      if ("visionOSFallback" in this.props) {
        return <>{this.props.visionOSFallback}</>;
      }
      return (
        <View style={[styles.container, styles.questFallback]}>
          <Text style={styles.questFallbackText}>
            AR is not supported on Apple Vision Pro.
          </Text>
        </View>
      );
    }

    if (isQuest) {
      if (!ViroARSceneNavigator._questWarningLogged) {
        console.warn(
          "[Viro] ViroARSceneNavigator is not supported on Meta Quest. " +
            "Use ViroXRSceneNavigator (auto-detects Quest) or ViroVRSceneNavigator instead."
        );
        ViroARSceneNavigator._questWarningLogged = true;
      }
      if ("questFallback" in this.props) {
        return <>{this.props.questFallback}</>;
      }
      return (
        <View style={[styles.container, styles.questFallback]}>
          <Text style={styles.questFallbackText}>
            AR is not supported on Meta Quest.
          </Text>
        </View>
      );
    }

    const items = this._renderSceneStackItems();

    // update the arSceneNavigator with the latest given props on every render
    // If the user simply passes us the props from the root React component,
    // then we'll have an extra 'rootTag' key which React automatically includes
    // so remove it from a copy, leaving the user's object untouched.
    const appProps = withoutRootTag(this.props.viroAppProps);
    this.arSceneNavigator.viroAppProps = appProps;
    this.sceneNavigator.viroAppProps = appProps;

    const {
      viroAppProps: _viroAppProps,
      onTrackingUpdated: _onTrackingUpdated,
      provider,
      cloudAnchorProvider,
      geospatialAnchorProvider,
      worldMeshConfig,
      ...restProps
    } = this.props;

    // The caller's style goes on a plain View: Viro's native views take
    // `position` as a 3D vector, and on Android a style `position` reaches that
    // prop and throws, which a release build answers by tearing React down.
    return (
      <View style={[styles.root, this.props.style]}>
        <VRTARSceneNavigator
          ref={(component) => {
            this._component = component;
          }}
          {...restProps}
          cloudAnchorProvider={provider ?? cloudAnchorProvider ?? "reactvision"}
          geospatialAnchorProvider={
            provider ?? geospatialAnchorProvider ?? "reactvision"
          }
          worldMeshConfig={nativeWorldMeshConfig(worldMeshConfig)}
          viroAppProps={appProps ?? {}}
          currentSceneIndex={this.state.currentSceneIndex}
          style={styles.container}
          key={this.state.internalRemountKey}
          onTabSwitch={this._onTabSwitch}
          onARSessionError={this._onARSessionError}
          onBodyTracking={this._onBodyTracking}
        >
          {items}
        </VRTARSceneNavigator>
      </View>
    );
  }
}

/** React Native converts the colors of props and styles, not one inside an object prop. */
function nativeWorldMeshConfig(config?: ViroWorldMeshConfig) {
  if (config?.debugDrawColor == null) return config;
  const { debugDrawColor, ...rest } = config;
  const color = processColor(debugDrawColor);
  return color == null ? rest : { ...rest, debugDrawColor: color };
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  questFallback: {
    backgroundColor: "#000",
    padding: 24,
  },
  questFallbackText: {
    color: "#fff",
    fontSize: 16,
    textAlign: "center",
  },
});

const VRTARSceneNavigator = requireNativeComponent<any>(
  "VRTARSceneNavigator",
  // @ts-ignore
  ViroARSceneNavigator,
  {
    nativeOnly: { currentSceneIndex: true },
  }
);

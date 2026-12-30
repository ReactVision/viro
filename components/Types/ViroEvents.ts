/**
 * Copyright (c) 2021-present, Viro Media, Inc.
 * All rights reserved.
 *
 * This source code is licensed under the BSD-style license found in the
 * LICENSE file in the root directory of this source tree. An additional grant
 * of patent rights can be found in the PATENTS file in the same directory.
 *
 * To do
 * - source types
 * - clickState types
 */

import {
  ViroARTrackingReasonConstants,
  ViroTrackingStateConstants,
} from "../ViroConstants";
import { Viro3DPoint, ViroRotation, ViroSource } from "./ViroUtils";

export type ViroHoverEvent = {
  isHovering: boolean;
  position: Viro3DPoint;
  source: ViroSource;
};

export type ViroClickEvent = {
  position: Viro3DPoint;
  source: ViroSource;
};

export type ViroClickStateEvent = {
  clickState: ViroClickState;
  position: Viro3DPoint;
  source: ViroSource;
};

export type ViroClickState =
  | ViroClickStateTypes.CLICK_DOWN
  | ViroClickStateTypes.CLICK_UP
  | ViroClickStateTypes.CLICKED;

export enum ViroClickStateTypes {
  CLICK_DOWN = 1, // Click Down: Triggered when the user has performed a click down action while hovering on this control.|
  CLICK_UP = 2, // Click Up: Triggered when the user has performed a click up action while hovering on this control.|
  CLICKED = 3, // Clicked: Triggered when the user has performed both a click down and click up action on this control sequentially, thereby having "Clicked" the object.|
}

export type ViroTouchEvent = {
  touchState: any; // TODO: is there a better type for this?
  touchPos: Viro3DPoint;
  source: ViroSource;
};

export type ViroScrollEvent = {
  scrollPos: Viro3DPoint;
  source: ViroSource;
};

export type ViroSwipeEvent = {
  swipeState: any; // TODO: is there a better type for this?
  source: ViroSource;
};

export type ViroFuseEvent = {
  source: ViroSource;
};

export type ViroPinchEvent = {
  pinchState: ViroPinchState;
  scaleFactor: number;
  source: ViroSource;
};

export type ViroPinchState =
  | ViroPinchStateTypes.PINCH_START
  | ViroPinchStateTypes.PINCH_MOVE
  | ViroPinchStateTypes.PINCH_END;

export enum ViroPinchStateTypes {
  PINCH_START = 1, // Triggered when the user has started a pinch gesture.
  PINCH_MOVE = 2, // Triggered when the user has adjusted the pinch, moving both fingers.
  PINCH_END = 3, //  When the user has finishes the pinch gesture and released both touch points.
}

export type ViroRotateEvent = {
  rotateState: ViroRotateState;
  rotationFactor: number; // TODO: confirm this type is correct
  source: ViroSource;
};

export type ViroRotateState =
  | ViroRotateStateTypes.ROTATE_START
  | ViroRotateStateTypes.ROTATE_MOVE
  | ViroRotateStateTypes.ROTATE_END;

export enum ViroRotateStateTypes {
  ROTATE_START = 1, // Triggered when the user has started a rotation gesture.
  ROTATE_MOVE = 2, // Triggered when the user has adjusted the rotation, moving both fingers.
  ROTATE_END = 3, //  When the user has finishes the rotation gesture and released both touch points.
}

export type ViroDragEvent = {
  dragToPos: Viro3DPoint;
  source: ViroSource;
};

export type ViroPlatformEvent = {
  platformInfoViro: ViroPlatformInfo;
};

export type ViroCollisionEvent = {
  viroTag: string;
  collidedPoint: Viro3DPoint;
  collidedNormal: Viro3DPoint;
};

/**
 * Platform information for the current device.
 *
 * | |iOS Cardboard|Android Cardboard| Daydream | GearVR
 * |-------------------|---------------|---------------|---------------|---------------|
 * |Platform|gvr|gvr|gvr|ovr-mobile|
 * |Headset|cardboard|cardboard|daydream|gearvr|
 * |Controller|cardboard|cardboard|daydream|gearvr|
 */
export type ViroPlatformInfo = {
  platform: ViroPlatformTypes;
  /** @deprecated */
  vrPlatform: ViroPlatformTypes;
  headset: ViroHeadsetTypes;
  controller: ViroControllerTypes;
};

export enum ViroPlatformTypes {
  GVR = "gvr",
  GEAR_VR = "ovr-mobile",
  QUEST = "quest",
}

export enum ViroHeadsetTypes {
  CARDBOARD = "cardboard",
  DAYDREAM = "daydream",
  GEARVR = "gearvr",
}

export enum ViroControllerTypes {
  CARDBOARD = "cardboard",
  DAYDREAM = "daydream",
  GEARVR = "gearvr",
}

export type ViroCameraTransformEvent = {
  cameraTransform: number[];
};

export type ViroPlatformUpdateEvent = {
  platformInfoViro: ViroPlatformInfo;
};

export type ViroCameraTransform = {
  /** @deprecated The cameraTransform key will be deprecated in a future release */
  cameraTransform: {
    position: Viro3DPoint;
    rotation: ViroRotation;
    forward: Viro3DPoint;
    up: Viro3DPoint;
  };
  position: Viro3DPoint;
  rotation: ViroRotation;
  forward: Viro3DPoint;
  up: Viro3DPoint;
};

export type ViroExitViroEvent = {};

export type ViroErrorEvent = {
  error: Error;
};

/** ===========================================================================
 * Quest / OpenXR Hand Tracking Types (M4)
 * ============================================================================ */

export type ViroJoint = {
  position: Viro3DPoint;
  /** Sphere radius representing finger pad size (meters). */
  radius: number;
};

export type ViroHandJoints = {
  wrist: ViroJoint;
  thumbMetacarpal: ViroJoint;
  thumbProximal: ViroJoint;
  thumbDistal: ViroJoint;
  thumbTip: ViroJoint;
  indexMetacarpal: ViroJoint;
  indexProximal: ViroJoint;
  indexIntermediate: ViroJoint;
  indexDistal: ViroJoint;
  indexTip: ViroJoint;
  middleMetacarpal: ViroJoint;
  middleProximal: ViroJoint;
  middleIntermediate: ViroJoint;
  middleDistal: ViroJoint;
  middleTip: ViroJoint;
  ringMetacarpal: ViroJoint;
  ringProximal: ViroJoint;
  ringIntermediate: ViroJoint;
  ringDistal: ViroJoint;
  ringTip: ViroJoint;
  littleMetacarpal: ViroJoint;
  littleProximal: ViroJoint;
  littleIntermediate: ViroJoint;
  littleDistal: ViroJoint;
  littleTip: ViroJoint;
};

export type ViroHandPinchEvent = {
  hand: "left" | "right";
  /** World-space position of the pinch point (midpoint between thumb tip and index tip). */
  position: Viro3DPoint;
  /** Pinch strength [0..1] from XR_FB_hand_tracking_aim, or 1.0 on pinch-complete fallback. */
  pinchStrength: number;
};

/**
 * Skeletal hand data dispatched via onHandUpdate (Meta Quest), up to 30 times a
 * second. Positions are in metres in scene coordinates. null when the hand is
 * not tracked.
 */
export type ViroHandUpdateEvent = {
  left: ViroHandJoints | null;
  right: ViroHandJoints | null;
};

/** ===========================================================================
 * Viro Animation Events
 * ============================================================================ */
export type ViroAnimationStartEvent = {};
export type ViroAnimationFinishEvent = {};

/** ===========================================================================
 * Viro Loading Events
 * ============================================================================ */
export type ViroLoadStartEvent = {};
export type ViroLoadEndEvent = {
  success: boolean;
};
export type ViroLoadErrorEvent = ViroErrorEvent;

/** ===========================================================================
 * Viro 360 Video Events
 * ============================================================================ */
export type ViroVideoBufferStartEvent = {};
export type ViroVideoBufferEndEvent = {};
export type ViroVideoUpdateTimeEvent = {
  currentTime: number;
  totalTime: number;
};
export type ViroVideoErrorEvent = ViroErrorEvent;
export type ViroVideoFinishEvent = ViroErrorEvent;

/** ===========================================================================
 * Viro Animated Component Events
 * ============================================================================ */
export type ViroAnimatedComponentStartEvent = {};
export type ViroAnimatedComponentFinishEvent = {};

/** ===========================================================================
 * Viro AR Anchor Events
 * ============================================================================ */

/**
 * Classification of detected planes.
 * iOS 12+ provides ML-based classification via ARKit.
 * Android provides basic inference from plane orientation.
 */
export type ViroARPlaneClassification =
  | "None"
  | "Wall"
  | "Floor"
  | "Ceiling"
  | "Table"
  | "Seat"
  | "Door"
  | "Window"
  | "Unknown";

/**
 * Alignment of detected planes with respect to gravity.
 */
export type ViroARPlaneAlignment =
  | "Horizontal"
  | "HorizontalUpward"
  | "HorizontalDownward"
  | "Vertical";

/**
 * Represents an AR anchor detected in the real world.
 */
export type ViroAnchor = {
  anchorId: string;
  type: "anchor" | "plane" | "image";
  position: [number, number, number];
  rotation: [number, number, number]; // In degrees
  scale: [number, number, number];
  // Plane-specific properties (present when type === "plane")
  center?: [number, number, number];
  width?: number;
  height?: number;
  alignment?: ViroARPlaneAlignment;
  classification?: ViroARPlaneClassification;
  vertices?: Array<[number, number, number]>;
  // Image-specific properties (present when type === "image")
  trackingMethod?: string;
};

export type ViroAnchorFoundMap = ViroAnchor;
export type ViroAnchorUpdatedMap = ViroAnchor;

export type ViroARAnchorRemovedEvent = {
  anchor: ViroAnchor;
};
export type ViroARAnchorUpdatedEvent = {
  anchorUpdatedMap: ViroAnchorUpdatedMap;
  anchor: ViroAnchor;
};
export type ViroARAnchorFoundEvent = {
  anchorFoundMap: ViroAnchorFoundMap;
  anchor: ViroAnchor;
};

/** ===========================================================================
 * Viro AR Plane Events
 * ============================================================================ */
export type ViroPlaneUpdatedMap = ViroAnchor;
export type ViroPlaneUpdatedEvent = any;
export type ViroARPlaneSizes = any;

/** ===========================================================================
 * Viro AR Hit Test
 * ============================================================================ */
export type ViroCameraARHitTestEvent = {
  hitTestResults: ViroARHitTestResult[];
  cameraOrientation: number[];
};
export type ViroCameraARHitTest = {
  hitTestResults: ViroARHitTestResult[];
  cameraOrientation: {
    position: Viro3DPoint;
    rotation: ViroRotation;
    forward: Viro3DPoint;
    up: Viro3DPoint;
  };
};

export type ViroARHitTestResult = {
  type:
    | "ExistingPlaneUsingExtent"
    | "ExistingPlane"
    | "EstimatedHorizontalPlane"
    | "FeaturePoint"
    | "DepthPoint";
  transform: {
    position: Viro3DPoint;
    rotation: ViroRotation;
    scale: Viro3DPoint;
  };
  hasDepthData: boolean;
  depthValue?: number;
  depthConfidence?: number;
  depthSource?: "lidar" | "monocular" | "arcore" | "none";

  /** @internal - Hit result ID for anchor creation, auto-generated */
  _hitResultId?: string;
};

/**
 * What `ViroARScene.createAnchoredNode` returns for the anchor it made. Nothing
 * can be attached to it, and the transform is the one at creation.
 */
export type ViroARNodeReference = {
  /** Unique identifier for the node */
  nodeId: string;

  /** React tag for the native view */
  reactTag: number;

  /** ID of the associated AR anchor */
  anchorId?: string;

  /** Transform of the anchor when it was created */
  transform?: {
    position: Viro3DPoint;
    rotation: ViroRotation;
    scale: Viro3DPoint;
  };
};

export type ViroARPointCloudUpdateEvent = {
  pointCloud: ViroARPointCloud;
};

export type ViroARPointCloud = any;

/**
 * Why an AR session could not start (ViroARSceneNavigator's onARSessionError).
 * Android reports ARCore's startup errors; iOS reports a denied camera and a
 * device without world tracking.
 */
export type ViroARSessionErrorCode =
  | "CAMERA_PERMISSIONS_NOT_GRANTED"
  | "AR_NOT_SUPPORTED"
  | "ARCORE_NOT_SUPPORTED"
  | "ARCORE_NOT_INSTALLED"
  | "ARCORE_USER_DECLINED_INSTALL"
  | "ARCORE_NEEDS_UPDATE"
  | "ARCORE_SDK_NEEDS_UPDATE"
  | "ARCORE_TRANSIENT"
  | "ARCORE_UNKNOWN";

export type ViroARSessionError = {
  error: ViroARSessionErrorCode;
  /** The platform's own description, for logs; may be empty. */
  message: string;
};

export type ViroTrackingUpdatedEvent = {
  state: ViroTrackingState;
  reason: ViroTrackingReason;
};

export type ViroTrackingState =
  | ViroTrackingStateConstants.TRACKING_NORMAL
  | ViroTrackingStateConstants.TRACKING_LIMITED
  | ViroTrackingStateConstants.TRACKING_UNAVAILABLE;

export type ViroTrackingReason =
  | ViroARTrackingReasonConstants.TRACKING_REASON_NONE
  | ViroARTrackingReasonConstants.TRACKING_REASON_EXCESSIVE_MOTION
  | ViroARTrackingReasonConstants.TRACKING_REASON_INSUFFICIENT_FEATURES
  | ViroARTrackingReasonConstants.TRACKING_REASON_INSUFFICIENT_LIGHT;

export type ViroAmbientLightUpdateEvent = {
  ambientLightInfo: ViroAmbientLightInfo;
};

export type ViroAmbientLightInfo = {
  intensity: number; // TODO: This might not be right
  color: string;
};

export type ViroWorldOrigin = {
  position: Viro3DPoint;
  rotation: ViroRotation;
};

export type ViroNativeTransformUpdateEvent = {
  position: Viro3DPoint;
};

export type ViroControllerStatusEvent = {
  controllerStatus: ViroControllerStatus;
  source: ViroSource;
};

export type ViroControllerStatus = any;

/** ===========================================================================
 * Viro AR Portal Events
 * ============================================================================ */
export type ViroPortalEnterEvent = any;
export type ViroPortalExitEvent = any;

/** ===========================================================================
 * Viro Sound Events
 * ============================================================================ */
export type ViroSoundFinishEvent = any;

/** ===========================================================================
 * Viro Cloud Anchor Events
 * ============================================================================ */

/**
 * State of a cloud anchor operation.
 * Maps to GARCloudAnchorState (iOS) and Anchor.CloudAnchorState (Android)
 */
export type ViroCloudAnchorState =
  | "None"
  | "Success"
  | "ErrorInternal"
  | "TaskInProgress"
  | "ErrorNotAuthorized"
  | "ErrorResourceExhausted"
  | "ErrorHostingDatasetProcessingFailed"
  | "ErrorCloudIdNotFound"
  | "ErrorResolvingSdkVersionTooOld"
  | "ErrorResolvingSdkVersionTooNew"
  | "ErrorHostingServiceUnavailable"
  /*
   * The ReactVision provider's host, resolve or scan was cancelled through
   * cancelCloudAnchorOperations(), for example by leaving a co-location session.
   */
  | "ErrorCancelled"
  /*
   * The five below come from the ReactVision provider rather than ARCore, and
   * were missing here while native already emitted them: the state crosses the
   * bridge as an untyped string, so nothing failed to compile and a caller
   * switching on this union silently missed every one of them.
   *
   * ErrorResolvingLocalizationNoMatch is the common one on phones — the 30
   * second SIFT window closing without two consistent matches. It says the
   * anchor was not recognised from here, not that it does not exist.
   */
  | "ErrorNetworkFailure"
  | "ErrorAuthenticationFailed"
  | "ErrorHostingInsufficientVisualFeatures"
  | "ErrorResolvingLocalizationNoMatch"
  | "ErrorAnchorExpired"
  /**
   * Emitted by JS platform guards, never by native: the running platform has no
   * cloud anchor path at all (Quest, visionOS). Distinct from a failure — there
   * was nothing to attempt.
   */
  | "ErrorNotSupported";

/**
 * Unified AR provider — controls both cloud anchors and geospatial anchors.
 */
export type ViroProvider = "none" | "arcore" | "reactvision";

/** @deprecated Use ViroProvider */
export type ViroCloudAnchorProvider = ViroProvider;

/**
 * Represents a cloud-hosted AR anchor.
 *
 * `position`/`rotation` are always in world coordinates at resolve time — how
 * that world pose was originally anchored depends on how the anchor was
 * hosted: `hostCloudAnchor()` ties it to a hand-placed physical anchor;
 * `finishScan()` (room/building-scale scans, no placed anchor) ties it to a
 * self-defined location frame instead (origin at the scan's camera-position
 * centroid, oriented by the first keyframe's heading). Callers do not need to
 * know which one produced a given `cloudAnchorId` — both resolve to the same
 * world-space shape.
 */
export type ViroCloudAnchor = {
  /** The local anchor ID */
  anchorId: string;
  /** The cloud anchor ID (assigned after successful hosting) */
  cloudAnchorId?: string;
  /** Current state of the cloud anchor */
  state: ViroCloudAnchorState;
  /** Position in world coordinates */
  position: [number, number, number];
  /** Rotation in degrees */
  rotation: [number, number, number];
  /** Scale */
  scale: [number, number, number];
  /**
   * Opaque CSV-encoded transform for this resolved anchor (WS-C). Pass it
   * straight into `loadWorldMeshFromFile()` as `resolvedTransform` to attach
   * a mesh snapshot hosted alongside this anchor. Treat as opaque; do not
   * parse or construct this value.
   */
  resolvedTransform?: string;
};

/**
 * Result of a host cloud anchor operation.
 */
export type ViroHostCloudAnchorResult = {
  success: boolean;
  cloudAnchorId?: string;
  error?: string;
  state: ViroCloudAnchorState;
  /**
   * What the host measured, pass or fail. A host that succeeds with `storedFeatures` below
   * `recommendedStoredFeatures` makes an anchor that resolves unreliably, so an app can ask
   * for another scan. Absent with the ARCore provider. The renderer keeps one record for the
   * last host, so two hosts running at once can report each other's numbers.
   */
  diagnostics?: ViroScanDiagnostics;
};

/**
 * Result of a finishScan() operation (WS-A room/building-scale scan, the
 * counterpart to ViroHostCloudAnchorResult for scans with no placed anchor).
 */
export type ViroFinishScanResult = {
  success: boolean;
  cloudAnchorId?: string;
  /**
   * Opaque token identifying the location frame this scan was hosted in.
   * Pass it straight into snapshotWorldMeshToFile() if attaching a mesh —
   * there is no placed anchor to derive one from otherwise. Treat as opaque;
   * do not parse or construct this value.
   */
  locationTransform?: string;
  error?: string;
  /**
   * What the coverage gate measured, when it is the reason this failed.
   *
   * The message is a sentence for a person; this is the same verdict in numbers, so an app can
   * say which one fell short instead of repeating "insufficient scan quality".
   */
  diagnostics?: ViroScanDiagnostics;
};

/**
 * How a scan is doing while it is still going.
 *
 * Safe to poll on a timer: the renderer reads the keyframe buffer's camera poses and
 * triangulates nothing.
 */
export type ViroScanStatus = {
  /** False when no ReactVision provider is configured — nothing is being scanned. */
  available: boolean;
  /** True between startScan() and finishScan(). */
  scanning?: boolean;
  keyframes?: number;
  /** Keyframe pairs at least 3 cm apart — the same measure the coverage gate applies. */
  viewpointPairs?: number;
  /**
   * Bounding-box diagonal of the camera path so far.
   *
   * Not the number the gate finally checks, which is the spread of the *triangulated points*
   * and only exists after finishScan(). Walking a wider path is what produces a wider cloud,
   * but treat this as guidance, not as a prediction.
   */
  cameraSpreadMeters?: number;
  minKeyframes?: number;
  minViewpointPairs?: number;
  minSpreadMeters?: number;
  meetsKeyframes?: boolean;
  meetsViewpointPairs?: boolean;
  meetsSpread?: boolean;
  /**
   * Points triangulated from the scan so far, and the count hosting needs.
   * Sent by renderers that triangulate while scanning; absent from older ones.
   */
  triangulatedPoints?: number;
  minTriangulatedPoints?: number;
  error?: string;
};

/** The measurements behind the last host, scan-based or anchor-placed, pass or fail. */
export type ViroScanDiagnostics = {
  /** False until a host has finished or failed in this session. */
  valid: boolean;
  keyframes?: number;
  triangulatedPoints?: number;
  viewpointPairs?: number;
  /** Spread of the triangulated points — the number the gate compared. */
  spreadMeters?: number;
  minPoints?: number;
  minViewpointPairs?: number;
  minSpreadMeters?: number;
  /**
   * Features the anchor stores, what the resolver matches against. 0 when a gate refused
   * the host before extraction. Below `minStoredFeatures` the host fails; below
   * `recommendedStoredFeatures` it succeeds but resolves unreliably. Absent from renderers
   * older than these fields.
   */
  storedFeatures?: number;
  minStoredFeatures?: number;
  recommendedStoredFeatures?: number;
};

/**
 * Result of loadVPSMap(). success is false when the bytes didn't parse as a
 * supported map — truncated, empty, or an unsupported format/version.
 */
export type ViroVPSMapLoadResult = {
  success: boolean;
  error?: string;
};

/**
 * One camera image for a VPS visual query (captureVPSQueryFrame()): the latest
 * AR frame's luma plane as a base64 JPEG, in the camera sensor's native
 * orientation, with the pinhole intrinsics of that image (pixels).
 */
export type ViroVPSQueryFrame = {
  image: string;
  width: number;
  height: number;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  /**
   * The camera's sensor pose when this frame was taken (16 numbers, opaque):
   * what a server-mode fix for the image is paired with
   * (reportVPSServerFix()). Absent from older native builds.
   */
  worldFromCamera?: number[];
};

/**
 * What `getCameraIntrinsics()` answers: the AR camera's focal length (`fx`, `fy`)
 * and principal point (`cx`, `cy`), in pixels of the camera image, and that
 * image's size. The image has the sensor's orientation, which is landscape on a
 * phone, not the screen's size or orientation.
 */
export type ViroCameraIntrinsicsResult =
  | {
      success: true;
      fx: number;
      fy: number;
      cx: number;
      cy: number;
      width: number;
      height: number;
    }
  | { success: false; error: string };

/** What `setCameraZoom()` answers: the zoom set, which is the one asked for within 1 and 10. */
export type ViroCameraZoomResult = { success: true; zoom: number } | { success: false; error: string };

/** What `setTorchEnabled()` answers. */
export type ViroTorchResult = { success: true } | { success: false; error: string };

/** What `captureCameraFrame()` takes. */
export type ViroCameraFrameOptions = {
  /** The longest side of the image, in pixels. The camera's own size at most. Default 1920. */
  maxSide?: number;
  /** JPEG quality, 0 to 1. Default 0.9. */
  quality?: number;
  /** "rgba" gives the raw pixels, 4 bytes each, always as base64. Default "jpeg". */
  format?: "jpeg" | "rgba";
  /** A file in the app's cache folder, which the app deletes, or base64. Default "file". */
  output?: "file" | "base64";
  /** The file's name, without a folder or extension. The same name replaces the file. */
  fileName?: string;
};

/** What `startCameraFrames()` takes; the image is 640 pixels and base64 unless asked otherwise. */
export type ViroCameraFramesOptions = ViroCameraFrameOptions & {
  /** The most frames a second, up to 30. Default 5. */
  fps?: number;
};

/**
 * One image of the AR camera, without the scene, and where it was taken from. The
 * image has the sensor's orientation, landscape on a phone, and `fx`, `fy`, `cx` and
 * `cy` are in its pixels.
 */
export type ViroCameraFrame = {
  /** The JPEG file, with `output: "file"`. */
  uri?: string;
  /** The JPEG or the raw pixels, with `output: "base64"` or `format: "rgba"`. */
  base64?: string;
  width: number;
  height: number;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  /**
   * The camera's pose in the AR world when it took the image: a 4 x 4 matrix by
   * columns, so the position is numbers 12, 13 and 14. The camera looks down its -Z,
   * with +X to the right of the image and +Y up.
   */
  worldFromCamera: number[];
  /** When the camera took it, in seconds of the AR session's clock. */
  timestamp: number;
  /** Degrees to turn the image clockwise for it to be upright on the screen. */
  displayRotation: 0 | 90 | 180 | 270;
};

export type ViroCameraFrameResult =
  | ({ success: true } & ViroCameraFrame)
  | { success: false; error: string };

export type ViroVPSQueryFrameResult =
  | ({ success: true } & ViroVPSQueryFrame)
  | { success: false; error: string };

/**
 * The latest continuous VPS localisation result against a map loaded with
 * loadVPSMap(), polled on a timer — a stand-in for an onLocalized event;
 * see getVPSLocalization().
 */
export type ViroVPSLocalizationResult = {
  /** False when no ReactVision provider is configured. */
  available: boolean;
  /** True while a map is loaded (between loadVPSMap() and unloadVPSMap()), or a server-mode session runs. */
  loaded?: boolean;
  /** "server" during a server-mode session (startVPSServerSession()), else "device". */
  mode?: "device" | "server";
  /**
   * True once the smoothed pose estimate has accepted at least one pair of
   * agreeing localisation hits. renderPose is only present once this is true.
   */
  converged?: boolean;
  /** Inlier count from the most recent raw localisation hit, whether or not it was accepted into the smoothed estimate. */
  lastHitInliers?: number;
  /** Reprojection RMS (pixels) from the most recent raw localisation hit. */
  lastHitReprojRms?: number;
  /**
   * The smoothed T_map_world applied to the current camera pose, as 16
   * comma-separated floats (column-major VROMatrix4f::getArray() order) —
   * the same encoding resolveCloudAnchor()/finishScan() use elsewhere.
   * Treat as opaque; only present when converged is true.
   */
  renderPose?: string;
  /**
   * The location's map frame in this session's world: the inverse of the
   * smoothed T_map_world, in the same encoding. It is the shared frame when
   * devices of different families meet in a VPS location
   * (`vpsLocationFrameSource`). Only present when converged is true, and
   * absent on native builds from before it was added.
   */
  worldFromMap?: string;
  error?: string;
};

/**
 * Result of snapshotWorldMeshToFile() (WS-C). filePath points at a local
 * cache file — pass it straight into rvUploadAsset() to persist it as a
 * cloud anchor asset.
 */
export type ViroWorldMeshSnapshotResult = {
  success: boolean;
  filePath?: string;
  error?: string;
};

/**
 * Result of loadWorldMeshFromFile() (WS-C). success is false if there was no
 * AR scene, world mesh was not enabled (see setWorldMeshEnabled), or the
 * file was malformed.
 */
export type ViroWorldMeshLoadResult = {
  success: boolean;
  error?: string;
};

/**
 * Result of a resolve cloud anchor operation. See {@link ViroCloudAnchor} for
 * how `anchor`'s pose relates to the original hosting method.
 */
export type ViroResolveCloudAnchorResult = {
  success: boolean;
  anchor?: ViroCloudAnchor;
  error?: string;
  state: ViroCloudAnchorState;
};

/**
 * Progress of a cloud anchor resolve, from `getCloudAnchorStatus()`.
 *
 * `message` is the useful field: resolving passes through downloading the
 * anchor, looking for it, and holding after a first match, and only the message
 * separates "never seen" from "seen once" — which is the difference between a
 * hopeless spot and one worth standing still in.
 */
export type ViroCloudAnchorStatus = {
  /** False when nothing is resolving; the other fields are then empty. */
  active: boolean;
  /** 0 to 1, monotonic within one resolve. */
  progress: number;
  message: string;
};

/**
 * Result of `rvCreateSharedFrame()` / `rvJoinSharedFrame()` (CL-H).
 *
 * `transform` is the same opaque, column-major CSV a resolved cloud anchor
 * returns, so a shared frame and a cloud anchor are interchangeable downstream.
 */
export type ViroSharedFrameResult = {
  success: boolean;
  /** UUID of the underlying platform anchor. */
  frameId?: string;
  transform?: string;
  error?: string;
};

/**
 * Fired by `<ViroARCloudAnchor>` once a cloud anchor has localised and its
 * location frame is established.
 *
 * `transform` is the same opaque token as `ViroCloudAnchor.resolvedTransform`.
 * Feed it to `parseLocationTransform()` when converting coordinates for another
 * device, or pass it straight into `loadWorldMeshFromFile()` for a mesh.
 */
export type ViroLocalizedEvent = {
  cloudAnchorId: string;
  /** Frame origin in this session's world coordinates. */
  position: [number, number, number];
  /** Frame orientation, Euler degrees. */
  rotation: [number, number, number];
  scale: [number, number, number];
  transform: string;
};

/**
 * @deprecated Never fired. The `onCloudAnchorStateChange` prop this typed was
 * declared on `ViroARSceneNavigator` and never wired to anything — no handler,
 * no native event constant on either platform — so an app that set it heard
 * nothing. The prop was removed in 3.0.1; this type is kept exported so an
 * existing import does not break, and will go in the next major.
 *
 * Cloud anchor state is available without it, and always was:
 *
 * - `hostCloudAnchor()` and `resolveCloudAnchor()` resolve with `state` on the
 *   result, which is the outcome this event would have reported.
 * - `rvGetCloudAnchor(anchorId)` returns the current state of a known anchor,
 *   for polling one you did not just host or resolve.
 */
export type ViroCloudAnchorStateChangeEvent = {
  anchorId: string;
  cloudAnchorId?: string;
  state: ViroCloudAnchorState;
  error?: string;
};

/** ===========================================================================
 * Viro Geospatial API Events and Types
 * ============================================================================ */

/** @deprecated Use ViroProvider */
export type ViroGeospatialAnchorProvider = ViroProvider;

/**
 * Earth tracking state.
 * Maps to GARSessionEarthState (iOS) and Earth.EarthState (Android)
 */
export type ViroEarthTrackingState =
  | "Enabled"
  | "Paused"
  | "Stopped"
  | "Localizing";

/**
 * State of an AR session recording. The same four values on every platform: the iOS bridge
 * returns them directly and the Android bridge maps its Java enum onto them.
 *
 * Web is not in the list on purpose: ViroARSceneNavigator.web.tsx exposes no imperative API at
 * all, so there is no getRecordingStatus to call there rather than one that answers "Unsupported".
 */
export type ViroRecordingStatus =
  | "None"
  | "Recording"
  | "IOError"
  | "Unsupported";

/**
 * Options of `ViroARSceneNavigator.startRecording()`.
 */
export type ViroRecordingOptions = {
  /**
   * Also record the device's depth (`depth/` PNGs and `depth` lines in session.jsonl). Needs
   * the navigator's `depthCaptureEnabled` prop and a device that measures depth; without
   * either, the recording is made without depth. A recording with more than about 54 minutes of
   * depth cannot be uploaded: it needs two files per frame and the upload zip holds at most
   * 65535 entries.
   *
   * @default false
   */
  depth?: boolean;
  /**
   * Longest sensor exposure while recording, in seconds (for example `1 / 60`). In low
   * light the camera exposes for up to a whole frame (1/30 s), and turning the phone then
   * smears every photo; a cap trades that blur for noise, which ViroScan filters. iOS 16
   * and later; ARCore cannot set the exposure, so Android ignores it.
   */
  maxExposure?: number;
  /**
   * Turn the torch on while recording. It lights only a few metres and moves with the
   * phone, which changes the shading between photos: it helps close-up scans in the dark
   * and hurts wide ones. On Android it reconfigures ARCore once, before the first frame.
   *
   * @default false
   */
  torch?: boolean;
  /**
   * Video codec. `"hevc"` keeps more detail of noisy low-light video at the same bitrate,
   * where the device has an HEVC encoder; otherwise the recording falls back to H.264 and
   * its header says so.
   *
   * @default "h264"
   */
  codec?: "h264" | "hevc";
  /**
   * Video bitrate in bits per second.
   *
   * @default 11000000
   */
  bitrate?: number;
  /**
   * Also capture high-resolution stills while the camera moves (every 20 cm or 8 degrees,
   * at most twice a second) under `stills/`, which ViroScan prefers to video frames for
   * photogrammetry. iOS 16 and later; ignored on Android.
   *
   * @default false
   */
  stills?: boolean;
};

/**
 * The camera's conditions for a scan at the last frame, from
 * `ViroARSceneNavigator.getCaptureConditions()`: use it to tell the user to add light or
 * move slower while recording. Fields the platform cannot give are left out.
 */
export type ViroCaptureConditions = {
  /** False until the AR session has delivered a frame; every other field is then absent. */
  valid: boolean;
  /** Sensor exposure of the last frame, in seconds. */
  exposureSec?: number;
  /** Sensor sensitivity (ISO). iOS 16 and later, and Android. */
  iso?: number;
  /** Ambient light estimate, in `lightUnit`. */
  lightIntensity?: number;
  /** `"lumen"`: ARKit's ambient intensity (about 1000 when well lit). `"pixel"`: ARCore's pixel intensity (0 to 1, about 0.5 when well lit). */
  lightUnit?: "lumen" | "pixel";
  trackingNormal?: boolean;
  /** How fast the camera is turning, smoothed over about 0.3 s. */
  angularSpeedDegPerSec?: number;
  /**
   * Motion blur the current turning speed gives at this exposure, in pixels of a 1440 px
   * wide photo (the width ViroScan uses). Above about 3 px photos lose detail.
   */
  predictedBlurPx?: number;
  /** Exposure (1/45 s or longer) or the light estimate says the scene is dark. */
  dark?: boolean;
};

/**
 * What `ViroARSceneNavigator.stopRecording()` resolves to, once video.mp4, session.jsonl and
 * any depth files are complete.
 */
export type ViroRecordingResult = {
  /** True when every file was written and closed and at least one frame was recorded. */
  success: boolean;
  /** Why the recording failed. Set whenever `success` is false. */
  error?: string;
  /** Seconds from the first to the last recorded frame. */
  durationSec: number;
  /** Camera frames recorded, one `pose` line each in session.jsonl. */
  frames: number;
  /** Depth frames written under `depth/`; 0 for a recording without depth. */
  depthFrames: number;
  /** `pose` lines carrying a GPS fix. */
  gpsFixes: number;
  /** High-resolution stills written under `stills/` (iOS, with `stills: true`). */
  stills?: number;
  /** Size in bytes of every file the recording wrote, when known. */
  bytes?: number;
};

/**
 * VPS (Visual Positioning System) availability at a location.
 */
export type ViroVPSAvailability = "Available" | "Unavailable" | "Unknown";

/**
 * Type of geospatial anchor.
 */
export type ViroGeospatialAnchorType = "WGS84" | "Terrain" | "Rooftop";

/**
 * Quaternion representation [x, y, z, w] in East-Up-South (EUS) coordinate frame.
 */
export type ViroQuaternion = [number, number, number, number];

/**
 * The camera's geospatial pose including location, orientation, and accuracy.
 */
export type ViroGeospatialPose = {
  /** Latitude in degrees */
  latitude: number;
  /** Longitude in degrees */
  longitude: number;
  /** Altitude in meters above the WGS84 ellipsoid */
  altitude: number;
  /** Heading in degrees (0 = North, 90 = East) */
  heading: number;
  /** Orientation quaternion [x, y, z, w] in EUS frame */
  quaternion: ViroQuaternion;
  /** Horizontal accuracy in meters (95% confidence) */
  horizontalAccuracy: number;
  /** Vertical accuracy in meters (95% confidence) */
  verticalAccuracy: number;
  /** Heading accuracy in degrees (95% confidence) */
  headingAccuracy: number;
  /** Orientation yaw accuracy in degrees (95% confidence) */
  orientationYawAccuracy: number;
};

/**
 * Represents a geospatial anchor in the AR session.
 */
export type ViroGeospatialAnchor = {
  /** Unique identifier for this anchor */
  anchorId: string;
  /** Type of geospatial anchor */
  type: ViroGeospatialAnchorType;
  /** Latitude in degrees */
  latitude: number;
  /** Longitude in degrees */
  longitude: number;
  /** Altitude in meters */
  altitude: number;
  /** Heading in degrees */
  heading: number;
  /** Position in world coordinates [x, y, z] */
  position: [number, number, number];
};

/**
 * Result of checking geospatial mode support.
 */
export type ViroGeospatialSupportResult = {
  supported: boolean;
  error?: string;
};

/**
 * Result of checking whether only approximate location is granted (WS-D).
 * When true, horizontalAccuracy will stay coarse and geospatial tracking
 * will never leave "Localizing" — surface an explicit error instead of
 * waiting on it to resolve on its own.
 */
export type ViroLocationAccuracyResult = {
  reduced: boolean;
  error?: string;
};

/**
 * Result of getting Earth tracking state.
 */
export type ViroEarthTrackingStateResult = {
  state: ViroEarthTrackingState;
  error?: string;
};

/**
 * Result of getting the camera geospatial pose.
 */
export type ViroGeospatialPoseResult = {
  success: boolean;
  pose?: ViroGeospatialPose;
  error?: string;
};

/**
 * Result of checking VPS availability.
 */
export type ViroVPSAvailabilityResult = {
  availability: ViroVPSAvailability;
  error?: string;
};

/**
 * Result of creating a geospatial anchor.
 */
export type ViroCreateGeospatialAnchorResult = {
  success: boolean;
  anchor?: ViroGeospatialAnchor;
  error?: string;
};

/** ===========================================================================
 * Viro Scene Semantics API Types
 * ============================================================================ */

/**
 * Semantic labels for scene classification.
 * Each pixel in the camera feed can be classified into one of these categories.
 */
export type ViroSemanticLabel =
  | "unlabeled"
  | "sky"
  | "building"
  | "tree"
  | "road"
  | "sidewalk"
  | "terrain"
  | "structure"
  | "object"
  | "vehicle"
  | "person"
  | "water";

/**
 * Semantic label fractions representing the percentage of pixels
 * for each label in the current frame.
 * Keys are semantic label names, values are fractions between 0.0 and 1.0.
 */
export type ViroSemanticLabelFractions = {
  unlabeled: number;
  sky: number;
  building: number;
  tree: number;
  road: number;
  sidewalk: number;
  terrain: number;
  structure: number;
  object: number;
  vehicle: number;
  person: number;
  water: number;
};

/**
 * Result of checking semantic mode support.
 */
export type ViroSemanticSupportResult = {
  supported: boolean;
  error?: string;
};

/**
 * Result of getting semantic label fractions.
 */
export type ViroSemanticLabelFractionsResult = {
  success: boolean;
  fractions?: ViroSemanticLabelFractions;
  error?: string;
};

/**
 * Result of getting a specific semantic label fraction.
 */
export type ViroSemanticLabelFractionResult = {
  success: boolean;
  fraction: number;
  error?: string;
};

// ===========================================================================
// Monocular Depth Estimation Types
// ===========================================================================

/**
 * Result of checking monocular depth support.
 */
export type ViroMonocularDepthSupportResult = {
  supported: boolean;
  error?: string;
};

/**
 * Result of checking if monocular depth model is available (bundled).
 */
export type ViroMonocularDepthModelAvailableResult = {
  available: boolean;
  error?: string;
};

/**
 * Result of checking monocular depth preference.
 */
export type ViroMonocularDepthPreferenceResult = {
  preferred: boolean;
  error?: string;
};

/**
 * A CPU copy of the current AR frame's whole depth map. Pixels are row-major
 * in the depth image's own axes (+x along a row, +y down the image), which
 * cover the same field of view as the camera image.
 */
export type ViroDepthMap = {
  /** "lidar" (iOS LiDAR), "monocular" (on-device depth model) or "arcore" (ARCore Depth API). */
  source: "lidar" | "monocular" | "arcore";
  width: number;
  height: number;
  /** Metres along the optical axis, width * height values; 0 means no estimate. */
  depth: Float32Array;
  confidenceWidth: number;
  confidenceHeight: number;
  /** Confidence in [0, 1], confidenceWidth * confidenceHeight values. Absent when the source gives none. */
  confidence?: Float32Array;
  /** Pinhole intrinsics in depth-image pixels; absent when unknown (monocular). */
  intrinsics?: { fx: number; fy: number; cx: number; cy: number };
  /** Column-major 4x4 camera pose (+y up, -z forward) of the image the depth belongs to. */
  cameraToWorld: number[];
};

/**
 * Result of getDepthMap().
 */
export type ViroDepthMapResult = {
  success: boolean;
  depthMap?: ViroDepthMap;
  error?: string;
};

/**
 * Result of checking if depth occlusion is supported on this device.
 */
export type ViroDepthOcclusionSupportResult = {
  supported: boolean;
  minARCoreVersion?: string;
  error?: string;
};

/**
 * Result of checking geospatial setup prerequisites.
 */
export type ViroGeospatialSetupStatusResult = {
  geospatialSupported: boolean;
  locationServicesAvailable: boolean;
  apiKeyConfigured: boolean;
  arCoreVersion?: string;
  error?: string;
};

/** The joints `onBodyTracking` gives, each with the one it hangs from. */
export type ViroBodyJointName =
  | "hips"
  | "spine"
  | "chest"
  | "neck"
  | "head"
  | "leftShoulder"
  | "leftElbow"
  | "leftHand"
  | "rightShoulder"
  | "rightElbow"
  | "rightHand"
  | "leftHip"
  | "leftKnee"
  | "leftFoot"
  | "rightHip"
  | "rightKnee"
  | "rightFoot";

export type ViroBodyJoint = {
  /** In the AR world, in meters. */
  position: [number, number, number];
  /** A quaternion, x, y, z, w. */
  rotation: [number, number, number, number];
  /** The joint this one hangs from; the hips have none. */
  parent?: ViroBodyJointName;
};

/** A person in the rear camera. */
export type ViroBody = {
  id: string;
  /** False while the person is out of view: the joints are the last ones known. */
  tracked: boolean;
  /** The person's height against a body of 1.71 m; the joints already have it. */
  scale: number;
  joints: Partial<Record<ViroBodyJointName, ViroBodyJoint>>;
};

export type ViroBodyTrackingEvent = {
  /** False when the device cannot track bodies. */
  supported: boolean;
  bodies: ViroBody[];
};

/**
 * Copyright (c) 2016-present, Viro Media, Inc.
 * All rights reserved.
 *
 */
import { ViroAnimations } from "./components/Animation/ViroAnimations";
import {
  StudioSceneNavigator,
  StudioARScene,
  StudioRecordingIndicator,
  StudioPlacementIndicator,
  StudioColocationIndicator,
  useStudioRecording,
  useStudioPlacement,
  useStudioColocation,
} from "./components/Studio";
import {
  ViroVisionOSModule,
  isVisionOS,
  enterImmersiveSpace,
  exitImmersiveSpace,
  setInputTuning,
  sharedSpaceState,
  sharedSpaceNextOutgoing,
  sharedSpacePushIncoming,
  sceneMeshStart,
  sceneMeshState,
  sceneMeshSnapshot,
} from "./components/VisionOS/ViroVisionOSModule";
import { Viro3DObject } from "./components/Viro3DObject";
import { Viro360Image } from "./components/Viro360Image";
import { Viro360Video } from "./components/Viro360Video";
import { ViroAnimatedImage } from "./components/ViroAnimatedImage";
import { ViroAmbientLight } from "./components/ViroAmbientLight";
import { ViroAnimatedComponent } from "./components/ViroAnimatedComponent";
import { ViroARCloudAnchor } from "./components/AR/ViroARCloudAnchor";
import { ViroSharedFrame } from "./components/AR/ViroSharedFrame";
import {
  isColocationAvailable,
  joinColocation,
  leaveColocation,
  setColocationLocalPose,
  getColocationState,
  getColocationPeers,
  getColocationDeviceId,
  VIRO_POSE_INTERVAL_MS,
} from "./components/AR/ViroColocation";
import { useViroColocation } from "./components/hooks/useViroColocation";
import { useViroColocationRoom } from "./components/hooks/useViroColocationRoom";
import {
  createColocationRoom,
  formatJoinCode,
  lookupColocationRoom,
  normaliseJoinCode,
} from "./components/AR/ViroColocationRooms";
import { ViroReplicationClient } from "./components/AR/ViroReplication";
import {
  ViroPhysicsReplicator,
  extrapolatePhysicsSample,
} from "./components/AR/ViroPhysicsReplication";
import { useViroReplicatedState } from "./components/hooks/useViroReplicatedState";
import {
  useViroSmoothedEntities,
  useViroSmoothedPeers,
} from "./components/hooks/useViroSmoothing";
import {
  approachFactor,
  approachQuat,
  approachVec3,
} from "./components/AR/ViroSmoothing";
import {
  useViroThrottledWrite,
  viroVec3Settled,
  VIRO_REPLICATION_WRITE_INTERVAL_MS,
} from "./components/hooks/useViroThrottledWrite";
import {
  cloudAnchorFrameSource,
  metaSpatialAnchorFrameSource,
  visionOSSharedSpaceFrameSource,
} from "./components/AR/ViroFrameSource";
import {
  parseLocationTransform,
  locationToWorld,
  worldToLocation,
  invertTransform,
  transformDirection,
  poseCsv,
} from "./components/AR/ViroLocationFrame";
import { ViroARImageMarker } from "./components/AR/ViroARImageMarker";
import { ViroARObjectMarker } from "./components/AR/ViroARObjectMarker";
import { ViroARTrackingTargets } from "./components/AR/ViroARTrackingTargets";
import { ViroARPlane } from "./components/AR/ViroARPlane";
import { ViroARPlaneSelector } from "./components/AR/ViroARPlaneSelector";
import { ViroMeasure } from "./components/AR/ViroMeasure";
import { ViroVPS } from "./components/AR/ViroVPS";
import { ViroVPSAnchor } from "./components/AR/ViroVPSAnchor";
import {
  findNearbyLocations,
  getLocationMapDownload,
  fetchMapBytes,
  findNearestMap,
  getLocationWorldMeshDownload,
  fetchAssetBytes,
  getLocationSemanticDownload,
  fetchLocationSemanticObjects,
  getLocationFileDownload,
  getScanFileDownload,
} from "./components/AR/ViroVPSMapDownload";
import {
  listLocations,
  getLocation,
  createLocation,
  renameLocation,
  deleteLocation,
  listScans,
} from "./components/AR/ViroVPSLocations";
import { queryLocationsByImage } from "./components/AR/ViroVPSQuery";
import {
  encodeRVWM,
  frameFromMapTransform,
  geometryRefusalMessage,
  registerGeometryInLocation,
  vpsGeometryFrameSource,
  vpsLocationRoomKey,
  worldMeshFromPlanes,
  visionOSSceneMeshCapture,
  planesMeshCapture,
} from "./components/AR/ViroVPSGeometry";
import { vpsLocationFrameSource, vpsVisualFrameSource } from "./components/AR/ViroVPSFrameSource";
import { uploadScanRecording, getScan, deleteScan } from "./components/AR/ViroVPSScanUpload";
import { ViroVPSError, ViroVPSErrorCodes, getVPSServerAddress } from "./components/AR/ViroVPSClient";
import {
  createViroCaptureGuidance,
  createViroCaptureHitSampler,
  nearestHitDistance,
  VIRO_CAPTURE_HINTS,
  VIRO_CAPTURE_RULES,
} from "./components/AR/ViroCaptureGuidance";
import { useViroCaptureGuidance } from "./components/hooks/useViroCaptureGuidance";
import { useViroTrackingReady } from "./components/hooks/useViroTrackingReady";
import { createUserTokenCredentials } from "./components/AR/ViroUserTokenCredentials";
import { ViroARScene } from "./components/AR/ViroARScene";
import { ViroARSceneNavigator } from "./components/AR/ViroARSceneNavigator";
import { ViroBox } from "./components/ViroBox";
import { ViroButton } from "./components/ViroButton";
import { ViroCamera } from "./components/ViroCamera";
import {
  ViroARTrackingReasonConstants,
  ViroRecordingErrorConstants,
  ViroTrackingStateConstants,
} from "./components/ViroConstants";
import { ViroController } from "./components/ViroController";
import { ViroVirtualJoystick } from "./components/ViroVirtualJoystick";
import { ViroVirtualButton } from "./components/ViroVirtualButton";
import { ViroGameLoop } from "./components/ViroGameLoop";
import { ViroGameLoopUtils } from "./components/ViroGameLoopUtils";
import {
  useViroMapCamera,
  viroMapCameraTransform,
} from "./components/useViroMapCamera";
import {
  useGameLoop,
  useLateUpdate,
  useFixedUpdate,
} from "./components/hooks/useGameLoop";
import { ViroDirectionalLight } from "./components/ViroDirectionalLight";
import { ViroFlexView } from "./components/ViroFlexView";
import { ViroGeometry } from "./components/ViroGeometry";
import { ViroLightingEnvironment } from "./components/ViroLightingEnvironment";
import { ViroImage } from "./components/ViroImage";
import {
  ViroMaterials,
  ViroMaterial,
  ViroShaderModifiers,
  ViroShaderUniform,
  ViroShaderModifier,
} from "./components/Material/ViroMaterials";
import { ViroMaterialVideo } from "./components/ViroMaterialVideo";
import { ViroCameraTexture } from "./components/ViroCameraTexture";
export type {
  ViroCameraPosition,
  ViroCameraReadyEvent,
} from "./components/ViroCameraTexture";
export type {
  ViroMapCameraState,
  ViroMapCameraOptions,
} from "./components/useViroMapCamera";
export type {
  ViroAnimationChain,
  ViroAnimationDict,
  ViroRegisterableAnimation,
} from "./components/Animation/ViroAnimations";
export type {
  PlayAnimationOptions,
  StopAnimationOptions,
} from "./components/ViroGameLoopUtils";
export type { ViroARCloudAnchorProps } from "./components/AR/ViroARCloudAnchor";
export type { ViroSharedFrameProps } from "./components/AR/ViroSharedFrame";
export type {
  ViroVPSProps,
  ViroVPSTrackingStateEvent,
  ViroVPSLocalizedEvent,
  ViroVPSWorldMeshEvent,
  ViroVPSStartTrackingResult,
  ViroVPSNavigator,
  ViroVPSErrorDetail,
} from "./components/AR/ViroVPS";
export type { ViroVPSTrackingState } from "./components/AR/ViroVPSTracking";
export type {
  ViroVPSAnchorProps,
  ViroVPSAnchorState,
  ViroVPSAnchorStateEvent,
} from "./components/AR/ViroVPSAnchor";
export type {
  ViroVPSNearbyLocation,
  ViroVPSMapDownload,
  ViroVPSAssetDownload,
  ViroVPSAssetKind,
  ViroVPSSemanticObject,
} from "./components/AR/ViroVPSMapDownload";
export type { ViroVPSQueryCandidate, ViroVPSQueryOptions } from "./components/AR/ViroVPSQuery";
export type {
  ViroGeometryRefusal,
  ViroVPSGeometryFit,
  ViroVPSGeometryFrameOptions,
  ViroWorldMeshData,
  ViroSceneMeshCaptureOptions,
} from "./components/AR/ViroVPSGeometry";
export type {
  ViroVPSFramePath,
  ViroVPSLocationFrameOptions,
  ViroVPSLocationFrameSource,
  ViroVPSVisualFrameOptions,
} from "./components/AR/ViroVPSFrameSource";
export type { ViroMeasureProps, ViroMeasureScene } from "./components/AR/ViroMeasure";
export type { ViroMeasurement, ViroMeasureUnits } from "./components/AR/ViroMeasureMath";
export type { ViroBody, ViroBodyJoint, ViroBodyJointName, ViroBodyTrackingEvent, ViroCameraFrame, ViroCameraFrameOptions, ViroCameraFrameResult, ViroCameraFramesOptions, ViroCameraIntrinsicsResult, ViroCameraZoomResult, ViroTorchResult, ViroVPSQueryFrame, ViroVPSQueryFrameResult } from "./components/Types/ViroEvents";
export type {
  Viro2DPoint,
  Viro3DPoint,
  ViroRotation,
  ViroScale,
  ViroUVCoordinate,
} from "./components/Types/ViroUtils";
export type {
  ViroVPSScanTarget,
  ViroVPSScan,
  ViroVPSScanOutput,
  ViroVPSMeshQuality,
  ViroVPSScanQuality,
  ViroVPSMeshConfidence,
  ViroVPSScanUploadOptions,
} from "./components/AR/ViroVPSScanUpload";
export type {
  ViroVPSConnection,
  ViroVPSCredentials,
  ViroVPSCredentialsProvider,
  ViroVPSCredentialsRequest,
  ViroVPSCredentialsSource,
  ViroVPSErrorCode,
} from "./components/AR/ViroVPSClient";
export type {
  ViroVPSLocation,
  ViroVPSActiveScanSummary,
  ViroVPSLocationPage,
  ViroVPSScanPage,
  ViroVPSPageOptions,
} from "./components/AR/ViroVPSLocations";
export type {
  ViroCaptureHint,
  ViroCaptureRules,
  ViroCaptureGuidance,
  ViroCaptureGuidanceState,
  ViroCaptureHitResult,
  ViroCaptureHitSampler,
  ViroCaptureHitSamplerOptions,
} from "./components/AR/ViroCaptureGuidance";
export type {
  ViroCaptureGuidanceOptions,
  ViroCaptureGuidanceResult,
} from "./components/hooks/useViroCaptureGuidance";
export type {
  ViroTrackingReadyOptions,
  ViroTrackingReadyResult,
} from "./components/hooks/useViroTrackingReady";
export type {
  ViroUserToken,
  ViroUserTokenCredentials,
  ViroUserTokenCredentialsOptions,
} from "./components/AR/ViroUserTokenCredentials";
export type {
  ViroColocationState,
  ViroColocationPeer,
  ViroColocationConfig,
  ViroColocationJoinResult,
} from "./components/AR/ViroColocation";
export type {
  UseViroColocationResult,
  UseViroColocationOptions,
} from "./components/hooks/useViroColocation";
export type {
  UseViroColocationRoomResult,
  UseViroColocationRoomOptions,
} from "./components/hooks/useViroColocationRoom";
export type {
  ViroColocationRoom,
  ViroColocationRoomsConfig,
  ViroColocationRoomResult,
  ViroFrameKind,
  ViroRoomFrame,
} from "./components/AR/ViroColocationRooms";
export type {
  ViroReplicatedEntity,
  ViroReplicationState,
  ViroReplicationConfig,
  ViroReplicationRejection,
  ViroReplicationRejectReason,
  ViroWriteOptions,
} from "./components/AR/ViroReplication";
export type {
  ViroScanCaptureMode,
  ViroScanCaptureOptions,
  ViroScanCaptureResult,
} from "./components/AR/ViroScanCapture";
export type {
  ViroPhysicsSample,
  ViroPhysicsPose,
  ViroPhysicsBodyBinding,
  ViroPhysicsReplicationOptions,
} from "./components/AR/ViroPhysicsReplication";
export type {
  UseViroReplicatedStateResult,
  UseViroReplicatedStateOptions,
} from "./components/hooks/useViroReplicatedState";
export type {
  ViroFrameSource,
  ViroFrameSupport,
  ViroFrameOutcome,
  ViroFrameSourceContext,
  ViroSharedFrameValue,
} from "./components/AR/ViroFrameSource";
export type { ViroLocationTransform } from "./components/AR/ViroLocationFrame";
export type {
  ViroWorldMeshConfig,
  ViroWorldMeshSource,
  ViroWorldMeshStats,
  ViroWorldMeshStatsResult,
  ViroWorldMeshUpdatedEvent,
} from "./components/Types/ViroWorldMesh";
export type {
  ViroSmoothingOptions,
  ViroEntitySmoothingOptions,
  ViroSmoothedFields,
} from "./components/hooks/useViroSmoothing";
export type { ViroVec3, ViroQuat } from "./components/AR/ViroSmoothing";
export type {
  ViroThrottledWrite,
  ViroThrottledWriteOptions,
} from "./components/hooks/useViroThrottledWrite";
import { ViroObjectDetector } from "./components/ViroObjectDetector";
export type {
  ViroDetectorMode,
  ViroDetectedObject,
  ViroDetectionBoundingBox,
  ViroDetectionEvent,
  ViroDetectorReadyEvent,
  ViroDetectorErrorEvent,
} from "./components/ViroObjectDetector";
export { VIRO_OBJECT_DETECTOR_UNAVAILABLE_ERROR } from "./components/ViroObjectDetector";
import { ViroNode } from "./components/ViroNode";
import { ViroOmniLight } from "./components/ViroOmniLight";
import { ViroOrbitCamera } from "./components/ViroOrbitCamera";
import { ViroParticleEmitter } from "./components/ViroParticleEmitter";
import { ViroPolygon } from "./components/ViroPolygon";
import { ViroPolyline } from "./components/ViroPolyline";
import { ViroPortal } from "./components/ViroPortal";
import { ViroPortalScene } from "./components/ViroPortalScene";
import { ViroQuad } from "./components/ViroQuad";
import { ViroScene } from "./components/ViroScene";
import { ViroSkyBox } from "./components/ViroSkyBox";
import { ViroSound } from "./components/ViroSound";
import type {
  ViroSoundOneShotOptions,
  ViroSpatialSoundOneShotOptions,
} from "./components/Utilities/ViroSoundOneShot";
import { ViroSoundField } from "./components/ViroSoundField";
import { ViroSpatialSound } from "./components/ViroSpatialSound";
import { ViroSphere } from "./components/ViroSphere";
import { ViroSpinner } from "./components/ViroSpinner";
import { ViroSpotLight } from "./components/ViroSpotLight";
import { ViroText } from "./components/ViroText";
import { ViroVideo } from "./components/ViroVideo";
import { ViroVRSceneNavigator } from "./components/ViroVRSceneNavigator";
import { ViroXRSceneNavigator } from "./components/ViroXRSceneNavigator";
import { Viro3DSceneNavigator } from "./components/Viro3DSceneNavigator";
import { hasOpenXRSupport, isQuest } from "./components/Utilities/ViroPlatform";
import { useAnySourceHover } from "./components/Utilities/useAnySourceHover";
import { useAnySourcePressed } from "./components/Utilities/useAnySourcePressed";
import { ViroTextStyle } from "./components/Styles/ViroTextStyle";
import { ViroStyle } from "./components/Styles/ViroStyle";
import {
  polarToCartesian,
  polarToCartesianActual,
  isARSupportedOnDevice,
  requestRequiredPermissions,
  checkPermissions,
  ViroARSupportResponse,
  ViroPermissionsResult,
  ViroPermission,
  latLngToMercator,
  gpsToArWorld,
} from "./components/Utilities/ViroUtils";
import { ViroARCamera } from "./components/AR/ViroARCamera";
import {
  ViroHoverEvent,
  ViroClickEvent,
  ViroClickStateEvent,
  ViroTouchEvent,
  ViroScrollEvent,
  ViroSwipeEvent,
  ViroFuseEvent,
  ViroPinchEvent,
  ViroRotateEvent,
  ViroDragEvent,
  ViroPlatformEvent,
  ViroCollisionEvent,
  ViroPlatformInfo,
  ViroCameraTransformEvent,
  ViroPlatformUpdateEvent,
  ViroCameraTransform,
  ViroExitViroEvent,
  ViroErrorEvent,
  ViroAnimationStartEvent,
  ViroAnimationFinishEvent,
  ViroLoadStartEvent,
  ViroLoadEndEvent,
  ViroLoadErrorEvent,
  ViroVideoBufferStartEvent,
  ViroVideoBufferEndEvent,
  ViroVideoUpdateTimeEvent,
  ViroVideoErrorEvent,
  ViroVideoFinishEvent,
  ViroAnimatedComponentStartEvent,
  ViroAnimatedComponentFinishEvent,
  ViroARAnchorRemovedEvent,
  ViroARAnchorUpdatedEvent,
  ViroARAnchorFoundEvent,
  ViroAnchor,
  ViroAnchorFoundMap,
  ViroAnchorUpdatedMap,
  ViroPlaneUpdatedMap,
  ViroPlaneUpdatedEvent,
  ViroARPlaneSizes,
  ViroCameraARHitTestEvent,
  ViroCameraARHitTest,
  ViroARHitTestResult,
  ViroARPointCloudUpdateEvent,
  ViroARPointCloud,
  ViroTrackingUpdatedEvent,
  ViroARSessionError,
  ViroARSessionErrorCode,
  ViroTrackingState,
  ViroTrackingReason,
  ViroAmbientLightUpdateEvent,
  ViroAmbientLightInfo,
  ViroWorldOrigin,
  ViroNativeTransformUpdateEvent,
  ViroControllerStatusEvent,
  ViroControllerStatus,
  ViroPortalEnterEvent,
  ViroPortalExitEvent,
  ViroSoundFinishEvent,
  ViroPinchStateTypes,
  ViroClickStateTypes,
  ViroRotateStateTypes,
  // Provider Types
  ViroProvider,
  // Cloud Anchor Types
  ViroCloudAnchorState,
  ViroCloudAnchorProvider,
  ViroCloudAnchor,
  ViroHostCloudAnchorResult,
  ViroResolveCloudAnchorResult,
  ViroCloudAnchorStateChangeEvent,
  // Geospatial Types
  ViroGeospatialAnchorProvider,
  ViroEarthTrackingState,
  ViroRecordingStatus,
  ViroRecordingOptions,
  ViroCaptureConditions,
  ViroRecordingResult,
  ViroVPSAvailability,
  ViroGeospatialAnchorType,
  ViroQuaternion,
  ViroGeospatialPose,
  ViroGeospatialAnchor,
  ViroGeospatialSupportResult,
  ViroEarthTrackingStateResult,
  ViroGeospatialPoseResult,
  ViroVPSAvailabilityResult,
  ViroCreateGeospatialAnchorResult,
  // Monocular Depth Estimation Types
  ViroMonocularDepthSupportResult,
  ViroMonocularDepthModelAvailableResult,
  ViroMonocularDepthPreferenceResult,
  ViroDepthMap,
  ViroDepthMapResult,
  // Quest / OpenXR Hand Tracking Types
  ViroJoint,
  ViroHandJoints,
  ViroHandPinchEvent,
  ViroHandUpdateEvent,
  // VPS-Lite scan observability
  ViroScanStatus,
  ViroScanDiagnostics,
} from "./components/Types/ViroEvents";
import { ViroSurface } from "./components/ViroSurface";
import { ViroSceneNavigator } from "./components/ViroSceneNavigator";
import { VIRO_VERSION } from "./components/Utilities/ViroVersion";
import { ViroTelemetry } from "./components/Utilities/ViroUsagePing";
import { ViroQuestEntryPoint } from "./components/ViroQuestEntryPoint";
import { VRQuestNavigatorBridge } from "./components/Utilities/VRQuestNavigatorBridge";
import {
  VRModuleOpenXR,
  useVRViewTag,
  exitVRScene,
  setPassthroughStyle,
  onRoomMoved,
  requestSpaceSetup,
} from "./components/Utilities/VRModuleOpenXR";
import type {
  VRModuleOpenXRType,
  ViroCaptureResult,
  ViroExitVROptions,
  ViroExitVRResult,
  ViroPassthroughStyle,
  ViroSpaceSetupResult,
} from "./components/Utilities/VRModuleOpenXR";
import { StreamingAudioManager } from "./components/Utilities/StreamingAudioManager";
import {
  ViroSynth,
  ViroSynthPreset,
  ViroSynthTone,
  ViroSynthWaveform,
} from "./components/Utilities/ViroSynth";
import {
  ViroUIRow,
  ViroUISlot,
  ViroUIColumn,
  ViroUIText,
  ViroUITitle,
  ViroUIPressable,
  ViroUIButton,
  ViroUICard,
  ViroUIPanel,
  ViroUIImage,
  ViroUIIcon,
  ViroUIIconButton,
  ViroUIToggle,
  ViroUIProgressBar,
  ViroUISlider,
  ViroUIDropdown,
  ViroUIScrollView,
  ViroUILightRig,
  ViroUI,
} from "./components/UI";
import type {
  ViroUIIconName,
  ViroUIButtonProps,
  ViroUICardProps,
  ViroUIColumnProps,
  ViroUIDropdownProps,
  ViroUIIconProps,
  ViroUIIconButtonProps,
  ViroUIImageProps,
  ViroUILightRigProps,
  ViroUIPanelProps,
  ViroUIPressableProps,
  ViroUIProgressBarProps,
  ViroUIRowProps,
  ViroUIScrollViewProps,
  ViroUISliderProps,
  ViroUISlotProps,
  ViroUITextProps,
  ViroUITitleProps,
  ViroUIToggleProps,
  ViroUISurfaceName,
  ViroUISpriteName,
  ViroUIPlanetName,
  ViroUITone,
  ViroUIPalette,
  ViroUIThemeName,
  ViroUIThemeState,
  ViroUIMaterials,
  ViroUIMaterialRole,
} from "./components/UI";
import { AppRegistry } from "react-native";

// Auto-register the Quest VR entry point. VRActivity launches this component
// as 'VRQuestScene'. Registering here means apps need no manual setup.
// Apps that need a custom VR root can re-register after importing this package.
AppRegistry.registerComponent("VRQuestScene", () => ViroQuestEntryPoint);

export {
  ViroARCloudAnchor,
  ViroSharedFrame,
  cloudAnchorFrameSource,
  metaSpatialAnchorFrameSource,
  visionOSSharedSpaceFrameSource,
  isColocationAvailable,
  joinColocation,
  leaveColocation,
  setColocationLocalPose,
  getColocationState,
  getColocationPeers,
  getColocationDeviceId,
  VIRO_POSE_INTERVAL_MS,
  useViroColocation,
  useViroColocationRoom,
  createColocationRoom,
  lookupColocationRoom,
  normaliseJoinCode,
  formatJoinCode,
  ViroReplicationClient,
  ViroPhysicsReplicator,
  extrapolatePhysicsSample,
  useViroReplicatedState,
  useViroSmoothedPeers,
  useViroSmoothedEntities,
  approachFactor,
  approachVec3,
  approachQuat,
  useViroThrottledWrite,
  viroVec3Settled,
  VIRO_REPLICATION_WRITE_INTERVAL_MS,
  ViroARImageMarker,
  ViroARObjectMarker,
  ViroARTrackingTargets,
  ViroARPlane,
  ViroARPlaneSelector,
  ViroMeasure,
  ViroVPS,
  ViroVPSAnchor,
  findNearbyLocations,
  getLocationMapDownload,
  fetchMapBytes,
  findNearestMap,
  getLocationWorldMeshDownload,
  fetchAssetBytes,
  getLocationSemanticDownload,
  fetchLocationSemanticObjects,
  queryLocationsByImage,
  registerGeometryInLocation,
  vpsGeometryFrameSource,
  vpsLocationFrameSource,
  vpsVisualFrameSource,
  vpsLocationRoomKey,
  worldMeshFromPlanes,
  encodeRVWM,
  frameFromMapTransform,
  geometryRefusalMessage,
  visionOSSceneMeshCapture,
  planesMeshCapture,
  uploadScanRecording,
  getScan,
  deleteScan,
  getLocationFileDownload,
  getScanFileDownload,
  listLocations,
  getLocation,
  createLocation,
  renameLocation,
  deleteLocation,
  listScans,
  getVPSServerAddress,
  ViroVPSError,
  ViroVPSErrorCodes,
  createViroCaptureGuidance,
  createViroCaptureHitSampler,
  nearestHitDistance,
  VIRO_CAPTURE_HINTS,
  VIRO_CAPTURE_RULES,
  useViroCaptureGuidance,
  useViroTrackingReady,
  createUserTokenCredentials,
  ViroARScene,
  ViroARSceneNavigator,
  ViroBox,
  ViroButton,
  ViroCamera,
  ViroController,
  ViroVirtualJoystick,
  ViroVirtualButton,
  ViroGameLoop,
  ViroGameLoopUtils,
  parseLocationTransform,
  locationToWorld,
  worldToLocation,
  invertTransform,
  transformDirection,
  poseCsv,
  useViroMapCamera,
  viroMapCameraTransform,
  useGameLoop,
  useLateUpdate,
  useFixedUpdate,
  ViroDirectionalLight,
  ViroFlexView,
  ViroGeometry,
  ViroLightingEnvironment,
  ViroImage,
  ViroMaterials,
  ViroARCamera,
  ViroMaterialVideo,
  ViroCameraTexture,
  ViroObjectDetector,
  ViroNode,
  ViroOmniLight,
  ViroOrbitCamera,
  ViroParticleEmitter,
  ViroPolygon,
  ViroPolyline,
  ViroPortal,
  ViroPortalScene,
  ViroQuad,
  ViroScene,
  ViroSurface,
  ViroSceneNavigator,
  ViroSkyBox,
  ViroAnimations,
  Viro3DObject,
  Viro360Image,
  Viro360Video,
  ViroAnimatedImage,
  ViroAmbientLight,
  ViroAnimatedComponent,
  ViroSound,
  ViroSoundField,
  ViroSpatialSound,
  ViroSphere,
  ViroSpinner,
  ViroSpotLight,
  ViroText,
  ViroVideo,
  ViroVRSceneNavigator,
  ViroXRSceneNavigator,
  ViroQuestEntryPoint,
  // Quest bridge — for custom VR roots and VRModuleOpenXR viewTag access
  VRQuestNavigatorBridge,
  VRModuleOpenXR,
  useVRViewTag,
  exitVRScene,
  setPassthroughStyle,
  onRoomMoved,
  requestSpaceSetup,
  Viro3DSceneNavigator,
  // Streaming audio
  StreamingAudioManager,
  ViroSynth,
  // UI kit
  ViroUIRow,
  ViroUISlot,
  ViroUIColumn,
  ViroUIText,
  ViroUITitle,
  ViroUIPressable,
  ViroUIButton,
  ViroUICard,
  ViroUIPanel,
  ViroUIImage,
  ViroUIIcon,
  ViroUIIconButton,
  ViroUIToggle,
  ViroUIProgressBar,
  ViroUISlider,
  ViroUIDropdown,
  ViroUIScrollView,
  ViroUILightRig,
  ViroUI,
  // Utilities
  hasOpenXRSupport,
  isQuest,
  useAnySourceHover,
  useAnySourcePressed,
  ViroARTrackingReasonConstants,
  ViroRecordingErrorConstants,
  ViroTrackingStateConstants,
  polarToCartesian,
  polarToCartesianActual,
  isARSupportedOnDevice,
  requestRequiredPermissions,
  checkPermissions,
  latLngToMercator,
  gpsToArWorld,
  // Types
  ViroARSupportResponse,
  ViroPermissionsResult,
  ViroPermission,
  ViroHoverEvent,
  ViroClickEvent,
  ViroClickStateEvent,
  ViroClickStateTypes,
  ViroTouchEvent,
  ViroScrollEvent,
  ViroSwipeEvent,
  ViroFuseEvent,
  ViroPinchEvent,
  ViroPinchStateTypes,
  ViroRotateEvent,
  ViroRotateStateTypes,
  ViroDragEvent,
  ViroPlatformEvent,
  ViroCollisionEvent,
  ViroPlatformInfo,
  ViroCameraTransformEvent,
  ViroPlatformUpdateEvent,
  ViroCameraTransform,
  ViroExitViroEvent,
  ViroErrorEvent,
  ViroAnimationStartEvent,
  ViroAnimationFinishEvent,
  ViroLoadStartEvent,
  ViroLoadEndEvent,
  ViroLoadErrorEvent,
  ViroVideoBufferStartEvent,
  ViroVideoBufferEndEvent,
  ViroVideoUpdateTimeEvent,
  ViroVideoErrorEvent,
  ViroVideoFinishEvent,
  ViroAnimatedComponentStartEvent,
  ViroAnimatedComponentFinishEvent,
  ViroARAnchorRemovedEvent,
  ViroARAnchorUpdatedEvent,
  ViroARAnchorFoundEvent,
  ViroAnchor,
  ViroAnchorFoundMap,
  ViroAnchorUpdatedMap,
  ViroPlaneUpdatedMap,
  ViroPlaneUpdatedEvent,
  ViroARPlaneSizes,
  ViroCameraARHitTestEvent,
  ViroCameraARHitTest,
  ViroARHitTestResult,
  ViroARPointCloudUpdateEvent,
  ViroARPointCloud,
  ViroTrackingUpdatedEvent,
  ViroARSessionError,
  ViroARSessionErrorCode,
  ViroTrackingState,
  ViroTrackingReason,
  ViroAmbientLightUpdateEvent,
  ViroAmbientLightInfo,
  ViroWorldOrigin,
  ViroNativeTransformUpdateEvent,
  ViroControllerStatusEvent,
  ViroControllerStatus,
  ViroPortalEnterEvent,
  ViroPortalExitEvent,
  ViroSoundFinishEvent,
  ViroTextStyle,
  ViroStyle,
  ViroMaterial,
  ViroShaderModifiers,
  ViroShaderUniform,
  ViroShaderModifier,
  VIRO_VERSION,
  ViroTelemetry,
  // Provider Types
  ViroProvider,
  // Cloud Anchor Types
  ViroCloudAnchorState,
  ViroCloudAnchorProvider,
  ViroCloudAnchor,
  ViroHostCloudAnchorResult,
  ViroResolveCloudAnchorResult,
  ViroCloudAnchorStateChangeEvent,
  // Geospatial Types
  ViroGeospatialAnchorProvider,
  ViroEarthTrackingState,
  ViroRecordingStatus,
  ViroRecordingOptions,
  ViroCaptureConditions,
  ViroRecordingResult,
  ViroVPSAvailability,
  ViroGeospatialAnchorType,
  ViroQuaternion,
  ViroGeospatialPose,
  ViroGeospatialAnchor,
  ViroGeospatialSupportResult,
  ViroEarthTrackingStateResult,
  ViroGeospatialPoseResult,
  ViroVPSAvailabilityResult,
  ViroCreateGeospatialAnchorResult,
  // Monocular Depth Estimation Types
  ViroMonocularDepthSupportResult,
  ViroMonocularDepthModelAvailableResult,
  ViroMonocularDepthPreferenceResult,
  ViroDepthMap,
  ViroDepthMapResult,
  // Quest / OpenXR Hand Tracking Types
  ViroJoint,
  ViroHandJoints,
  ViroHandPinchEvent,
  ViroHandUpdateEvent,
  // VPS-Lite scan observability
  ViroScanStatus,
  ViroScanDiagnostics,
  // Studio Integration
  StudioSceneNavigator,
  StudioARScene,
  StudioRecordingIndicator,
  StudioPlacementIndicator,
  StudioColocationIndicator,
  useStudioRecording,
  useStudioPlacement,
  useStudioColocation,
  // VisionOS
  ViroVisionOSModule,
  isVisionOS,
  enterImmersiveSpace,
  sharedSpaceState,
  sharedSpaceNextOutgoing,
  sharedSpacePushIncoming,
  sceneMeshStart,
  sceneMeshState,
  sceneMeshSnapshot,
  exitImmersiveSpace,
  setInputTuning,
};

export type {
  VRModuleOpenXRType,
  ViroCaptureResult,
  ViroExitVROptions,
  ViroExitVRResult,
  ViroPassthroughStyle,
  ViroSpaceSetupResult,
};
export type { ViroSoundOneShotOptions, ViroSpatialSoundOneShotOptions };
export type { ViroSynthPreset, ViroSynthTone, ViroSynthWaveform };
export type {
  ViroUIIconName,
  ViroUIButtonProps,
  ViroUICardProps,
  ViroUIColumnProps,
  ViroUIDropdownProps,
  ViroUIIconProps,
  ViroUIIconButtonProps,
  ViroUIImageProps,
  ViroUILightRigProps,
  ViroUIPanelProps,
  ViroUIPressableProps,
  ViroUIProgressBarProps,
  ViroUIRowProps,
  ViroUIScrollViewProps,
  ViroUISliderProps,
  ViroUISlotProps,
  ViroUITextProps,
  ViroUITitleProps,
  ViroUIToggleProps,
  ViroUISurfaceName,
  ViroUISpriteName,
  ViroUIPlanetName,
  ViroUITone,
  ViroUIPalette,
  ViroUIThemeName,
  ViroUIThemeState,
  ViroUIMaterials,
  ViroUIMaterialRole,
};
export type {
  ImmersiveSpaceStyle,
  ViroInputTuning,
  ViroSharedSpaceState,
  ViroSceneMeshState,
} from "./components/VisionOS/ViroVisionOSModule";

export type {
  StudioSceneResponse,
  StudioAsset,
  StudioAnimation,
  StudioCollisionBinding,
  StudioSceneFunction,
  StudioSceneMeta,
  StudioProjectMeta,
  StudioSceneNavigatorHandle,
  StudioSceneNavigatorProps,
  StudioApiError,
  StudioApiErrorFields,
  StudioColocationErrorCode,
  StudioColocationOptions,
  StudioColocationRoom,
  StudioColocationState,
  StudioQuestMenuItem,
  StudioVpsLocalization,
  StudioVpsState,
  StudioVpsStateEvent,
} from "./components/Studio";

export { isStudioApiError } from "./components/Studio";

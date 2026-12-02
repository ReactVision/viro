/**
 * Copyright (c) 2017-present, Viro Media, Inc.
 * All rights reserved.
 *
 * This source code is licensed under the BSD-style license found in the
 * LICENSE file in the root directory of this source tree. An additional grant
 * of patent rights can be found in the PATENTS file in the same directory.
 *
 * @providesModule ViroSpatialSound
 * @flow
 */
"use strict";

import * as React from "react";
import {
  findNodeHandle,
  NativeModules,
  NativeSyntheticEvent,
  Platform,
  requireNativeComponent,
  ViewProps,
} from "react-native";
// @ts-ignore
// The visionOS-safe resolver. Image.resolveAssetSource returns an empty uri there;
// see ViroAssetSource.ts for why, and what it falls back to.
import { resolveViroAssetSource as resolveAssetSource } from "./Utilities/ViroAssetSource";
import {
  playSoundOneShot,
  ViroSpatialSoundOneShotOptions,
} from "./Utilities/ViroSoundOneShot";
import { ViroErrorEvent, ViroSoundFinishEvent } from "./Types/ViroEvents";
import { Viro3DPoint, ViroNativeRef, ViroSource } from "./Types/ViroUtils";
import { checkMisnamedProps } from "./Utilities/ViroProps";
import { isVisionOS } from "./Utilities/ViroPlatform";
import { warnUnsupported } from "./Utilities/ViroUnsupported";

type Props = ViewProps & {
  // Source can either be a String referencing a preloaded file, a web uri, or a
  // local js file (using require())
  source: ViroSource;

  paused?: boolean;
  loop?: boolean;
  muted?: boolean;
  volume?: number;
  position: Viro3DPoint;
  rolloffModel?: string;
  minDistance?: number;
  maxDistance?: number;
  onFinish?: (event: NativeSyntheticEvent<ViroSoundFinishEvent>) => void;
  onError?: (event: NativeSyntheticEvent<ViroErrorEvent>) => void;
};

export class ViroSpatialSound extends React.Component<Props> {
  /**
   * Plays a clip preloaded with `ViroSound.preloadSounds` once, at a world position,
   * with no component mounted for it. For cues fired often (hits, pops, footsteps):
   * a `ViroSpatialSound` per cue creates a native sound and loads the clip each time.
   * The clip is decoded once and kept; a few plays of one clip can sound at once, and
   * beyond that the oldest ends. Android and iOS; it resolves false on visionOS and
   * the web.
   *
   * Resolves true when the clip was handed to the audio engine, false when it was
   * not (the name was not preloaded, or no scene is mounted). Never rejects.
   */
  static playOneShot = (
    name: string,
    position: Viro3DPoint,
    options?: ViroSpatialSoundOneShotOptions
  ): Promise<boolean> => playSoundOneShot(name, position, options);

  _component: ViroNativeRef = null;

  _onFinish = (event: NativeSyntheticEvent<ViroSoundFinishEvent>) => {
    this.props.onFinish && this.props.onFinish(event);
  };

  _onError = (event: NativeSyntheticEvent<ViroErrorEvent>) => {
    this.props.onError && this.props.onError(event);
  };

  setNativeProps = (nativeProps: Props) => {
    this._component?.setNativeProps(nativeProps);
  };

  render() {
    // ViroSpatialSound's view manager lives in VRTSound.mm, which the podspec excludes from the
    // visionOS renderer, so React has no view config for it and mounting fails with
    // "View config not found".
    if (isVisionOS) {
      warnUnsupported("ViroSpatialSound", "Apple Vision Pro", "Spatial audio is not part of the visionOS renderer.");
      return null;
    }
    checkMisnamedProps("ViroSpatialSound", this.props);

    var soundSrc = this.props.source;
    if (typeof soundSrc === "number") {
      soundSrc = resolveAssetSource(soundSrc);
    } else if (typeof soundSrc === "string") {
      /**
       * @todo
       *
       * This throws a typescript error:
       * Type '{ name: never; }' is not assignable to type 'ImageSourcePropType'.
       * Object literal may only specify known properties, and 'name' does not
       * exist in type 'ImageURISource | ImageURISource[]'.
       *
       * I assume that this works correctly for Viro, but we would need to standardize
       * this or remove this usage. The usage should be {uri: string} or require format
       * to be consistent with images/video.
       */
      soundSrc = { name: soundSrc } as any;
    }

    let nativeProps = Object.assign({} as any, this.props);
    nativeProps.source = soundSrc;
    nativeProps.onErrorViro = this._onError;
    nativeProps.onFinishViro = this._onFinish;
    nativeProps.ref = (component: ViroNativeRef) => {
      this._component = component;
    };

    return <VRTSpatialSound {...nativeProps} />;
  }

  getTransformAsync = async () => {
    return await NativeModules.VRTNodeModule.getNodeTransform(
      findNodeHandle(this)
    );
  };

  getBoundingBoxAsync = async () => {
    return await NativeModules.VRTNodeModule.getBoundingBox(
      findNodeHandle(this)
    );
  };

  seekToTime = (timeInSeconds: number) => {
    switch (Platform.OS) {
      case "ios":
        NativeModules.VRTSpatialSoundManager.seekToTime(
          findNodeHandle(this),
          timeInSeconds
        );
        break;
      case "android":
        NativeModules.UIManager.dispatchViewManagerCommand(
          findNodeHandle(this),
          NativeModules.UIManager.VRTSpatialSound.Commands.seekToTime,
          [timeInSeconds]
        );
        break;
    }
  };
}

var VRTSpatialSound = requireNativeComponent(
  "VRTSpatialSound",
  // @ts-ignore
  ViroSpatialSound,
  {
    nativeOnly: {
      onFinishViro: true,
      onErrorViro: true,
    },
  }
);

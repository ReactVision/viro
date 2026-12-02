import { NativeModules } from "react-native";
import type { Viro3DPoint } from "../Types/ViroUtils";

/** Options for `ViroSound.playOneShot`. */
export type ViroSoundOneShotOptions = {
  /** 0 to 1. Defaults to 1. */
  volume?: number;
};

/** Options for `ViroSpatialSound.playOneShot`. */
export type ViroSpatialSoundOneShotOptions = ViroSoundOneShotOptions & {
  /** How the clip fades with distance. Defaults to "none". */
  rolloffModel?: "none" | "linear" | "logarithmic";
  /** The distance at which the rolloff begins. Defaults to 0. */
  minDistance?: number;
  /** The distance at which the clip is silent. Defaults to 10. */
  maxDistance?: number;
};

type SoundModuleOneShot = {
  playOneShot?: (
    name: string,
    position: Viro3DPoint | null,
    options: ViroSpatialSoundOneShotOptions
  ) => Promise<boolean>;
};

let warnedUnsupported = false;

/**
 * Plays a clip preloaded with `ViroSound.preloadSounds` once, with no component
 * mounted for it: at `position` in world coordinates, or head-locked when `position`
 * is null. Resolves true when the clip was handed to the audio engine and false when
 * it was not (the name was not preloaded, no scene is mounted, or the platform has no
 * one-shot path). Never rejects, so it can be called and forgotten.
 *
 * Android and iOS play it; visionOS has no sound module, so it resolves false there
 * with one warning. The web has its own `playOneShot`, which resolves false.
 */
export function playSoundOneShot(
  name: string,
  position: Viro3DPoint | null,
  options?: ViroSpatialSoundOneShotOptions
): Promise<boolean> {
  const module = NativeModules.VRTSoundModule as SoundModuleOneShot | undefined;
  if (!module?.playOneShot) {
    if (!warnedUnsupported) {
      warnedUnsupported = true;
      console.warn(
        "[Viro] playOneShot has no audio path on this platform. Nothing was played."
      );
    }
    return Promise.resolve(false);
  }
  try {
    return Promise.resolve(module.playOneShot(name, position, options ?? {})).then(
      (played) => played === true,
      () => false
    );
  } catch {
    return Promise.resolve(false);
  }
}

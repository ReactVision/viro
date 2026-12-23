# Quest one-shot sound validation

Checks `ViroSpatialSound.playOneShot` and `ViroSound.playOneShot` (workaround ID
`viroreact-quest-spatial-one-shots`). They were written without a headset and without building the
native library, so this is the check. It needs a Quest 3, a release build with `xRMode: ["QUEST"]`,
and `@reactvision/react-viro` 3.4.0 or later, whose bundled renderer includes virocore#477.

## Running it

Put two short clips at `assets/pop.mp3` and `assets/chirp.mp3` beside `QuestSoundOneShots.tsx`
(none are shipped here), mount `QuestSoundOneShots` as a screen of the app, then:

```sh
adb logcat -s ReactNativeJS Viro
```

The scene preloads both clips, then fires 20 cues a second: pops circling the wearer two metres
away, and a head-locked chirp every tenth cue.

## What to look for

| Check | Expect |
|---|---|
| Preload works in a release build | `preload {"pop":{"result":true,…},"chirp":{"result":true,…}}`. Needs the `preloadSounds` fix in viro#638. |
| The clips are copied once | One `Viro: Copied resource res:/…` line per clip for the whole run, not one per cue. |
| Cues play, positioned | Pops are heard moving around the head; the chirp stays centred. `played` climbs and `refused` stays 0. |
| No player per cue | No `AVPlayer reset` / `prepared` lines while cues fire. |
| Nothing is held up | `worst tick lateness ms` stays in the low tens for 5 minutes, and the frame rate does not drop as cues build up. |
| Voices are bounded | With a clip longer than 0.4 s, at most 8 plays of it overlap: the oldest is cut off. |
| It survives re-entry | Leave to Home, re-enter: the cues still play. |

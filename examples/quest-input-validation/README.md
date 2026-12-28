# Quest input validation

A scene for checking, on a headset, the Quest input and session fixes in the `v3.4.0` section of
the CHANGELOG. None of them could be run on a device where they were written, so this is the
check. It needs a Quest 3 and a build with `xRMode: ["QUEST"]`.

## Running it

Mount `QuestInputValidation` (from `QuestInputValidation.tsx`) as a screen of the app, then:

```sh
adb shell setprop log.tag.ViroInput VERBOSE
adb logcat -s ReactNativeJS ViroInput Viro VRLauncher Viro-VRTController Viro-VRTManagedAnimation AndroidRuntime
```

`ViroInput` is the bridge's trace of each click on its way to JavaScript. It is off unless that
property is set.

## What to look for

| Check | How | Expect |
|---|---|---|
| No crash at launch (`viroreact-controller-ray-before-attach`) | Launch 10 times. The scene asks for a ray in the same tick as it mounts. | No `NullPointerException` in `ControllerModule`. The `rays` line shows `notReady` above 0 from the first frames and then stops growing, while `resolved` climbs. |
| Every ray request settles (`viroreact-controller-ray-weak-callback`) | Leave it running for 5 minutes. For GC pressure, run `adb shell am send-trim-memory <package> RUNNING_CRITICAL` in a loop. | `unsettled` is 0 or 1 on every `rays` line, `timedOut` stays 0, and `resolved` passes 10,000. |
| An equal `animation` prop does not play again | Watch the first 5 seconds. | `100 re-renders done, animation starts: 1`, the box turns smoothly, and no `Unable to play animation` lines. |
| Clicks reach `ViroController` (`viroreact-quest-controller-click-route`) | Pull each trigger, then A, X and menu, three times: aimed at nothing, at the box, at the text. Then press B, re-enter, and press Y: both also exit the headset view. Then leave to Home, re-enter and repeat. | For each press, `onClickState via ViroController` with ClickDown, ClickUp and Clicked and the right source: 1 right trigger, 4 left trigger, 5 A, 3 B, 6 X, 7 Y, 13 menu. **Not expected to pass on the bridge changes alone**: the cause is not known yet, and the menu button's route is in the renderer. Use the trace below to find where a click stops. |
| One scene per headset view | Enter, go Home, return and enter again quickly, 20 times. | `scene mounted, now 1` each time, never 2. One VRActivity in `adb shell dumpsys activity activities`. No crash. |
| `onHandUpdate` (`viroreact-quest-hand-update`) | Put the controllers down and show both hands, and move the right index finger. Then put both hands out of view. | `onHandUpdate left true right true` once a second, with `updates/s` near 30 and the right index tip's position following the finger (metres, scene coordinates). With one hand behind the back, that hand is `false`. When neither hand is tracked any longer, one `onHandUpdate left false right false` and then nothing more. Needs viro 3.4.0 or later. |

## If a click does not reach `ViroController`

With `log.tag.ViroInput` set, each click that reaches the bridge logs four lines. The last one
present says where it stopped:

1. `ComponentEventDelegate.onClick source=… -> VRTController tag N`: the renderer delivered the click
   to the controller's delegate. **Absent: the click was lost in the renderer**, not in the bridge.
   With viro 3.4.0 or later the lines before it say where: `OpenXR button edge`,
   then `presenter onClick … -> controller delegate` (or `dropped: …` with the reason), then
   `EventDelegate onClick … -> Java`.
2. `ViroEventEmitter onClickViro tag N dispatched`: handed to React Native. `dropped: …` here means
   the view's tag did not resolve.
3. `raw topClickViro reached JS, source … state …` from JavaScript: React Native received the event
   and is about to look for a handler.
4. `onClickState via ViroController` from JavaScript.

Each press sends the event twice when both routes work (except the menu button's `Clicked`, which
the scene root does not get): once for the `ViroController` and once for
the scene root, so expect two `raw topClickViro` lines and both `onClickState via …` lines.

### If line 2 or 3 is there and line 4 is not

Then the click reached React Native and no handler was called, which points at React Native rather
than ViroReact. Shooting worked in Soak Squad on ViroReact 3.1.1 with React Native 0.86 and broke
in the commit that moved to 3.2.3 and React Native 0.88 together, and 0.88 turned on a new event
dispatcher (`enableNativeEventTargetEventDispatching`, a JavaScript feature flag). To test it, turn
the flag off and run again.

The override cannot go in the app's entry file. React Native throws `Feature flags were accessed
before being overridden` once any flag has been read, and its own setup (`InitializeCore`, which
Metro runs before the entry file) reads several. It has to run before that. Put it in a file of
its own:

```js
// disableEventTargetDispatch.js
require("react-native/src/private/featureflags/ReactNativeFeatureFlags").override({
  enableNativeEventTargetEventDispatching: () => false,
});
```

and have Metro run that file first, in `metro.config.js`:

```js
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
const runBeforeMain = config.serializer.getModulesRunBeforeMainModule;
config.serializer.getModulesRunBeforeMainModule = (...args) => [
  require.resolve("./disableEventTargetDispatch.js"),
  ...(runBeforeMain ? runBeforeMain(...args) : []),
];
module.exports = config;
```

**This has not been run.** Check that it took before reading anything into the result: the scene
logs `EventTarget dispatching: false` when it mounts. If it logs `true`, or the app fails at start
with the error above, the override did not apply and the run says nothing about the dispatcher.

If `onClickState via ViroController` then arrives, the new dispatcher is what drops it. Reading
React Native 0.88.1 did not show why it would: `onClickViro` is registered as a direct event for
every Viro view alike, and `ViroARScene` received it on the run where `ViroController` did not.

`VRTController [tag N, …] setViroContext`, `canClick=` and `onTearDown` lines show when the
delegate was set, whether clicks were enabled on it, and whether it was disposed while mounted. A
`replaces … as the receiver of controller events` warning means two `ViroController`s are mounted
under one navigator, and only the newer one receives events.

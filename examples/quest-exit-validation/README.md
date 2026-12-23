# Quest exit validation

Checks that `exitVRScene()` leaves the headset view and that it can be entered again (workaround
ID `viroreact-quest-exit-vr-scene`). The change was written without a headset, so this is the
check. It needs a Quest 3 and a release build with `xRMode: ["QUEST"]`.

## Running it

Mount `QuestExitValidation` (from `QuestExitValidation.tsx`) as a screen of the app, then:

```sh
adb logcat -s ReactNativeJS VRLauncher
```

Click **Exit** in the headset view, then **Enter immersive view** on the panel. Do it 20 times.

## What to look for

| Check | Expect |
|---|---|
| Each exit closes the headset view | The panel is in front after every Exit. `exit N result {"finished":1,"panel":"home"}`, and `VRLauncher: exitVRScene: finished 1 VRActivity, panel home`. |
| No exit is silent | Never `finished: 0`. If it is, note `panel` (`"unknown"`: the native module is older than this result, is absent, or rejected the call) and look in the logcat for `no live VRActivity was found`, `exitVRScene failed` or `could not finish`. Open an issue on the viro repo with the logcat. |
| Each entry works | `scene mounted, now 1` after every Enter, never 2. |
| The panel comes back where it was | The panel reappears where the wearer left it, not somewhere else in the room. |

Then set `PANEL_ROUTE` to `"direct"` at the top of the file and repeat. The result should read
`"panel":"started"`. Compare where the panel reappears with the `"home"` run. `"home"` is the
default; change it only if `"direct"` places the panel as well or better.

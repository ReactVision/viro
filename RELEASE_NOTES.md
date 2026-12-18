# Release Notes

## v3.5.1

**Android and Quest games that move many objects a frame run lighter, cloud anchor hosts refuse anchors too thin to resolve and say how many features they stored, `ViroVRSceneNavigator` and `ViroSceneNavigator` draw again on iOS, and a round of web fixes.**

### Performance

- **Android and Quest: moving many objects in a frame costs the main thread one pass over the scene.** Every position, rotation or scale set walked the whole scene to update its bounds.

### Cloud anchors

- **A host that stores fewer than 100 features fails with `InsufficientFeatures`** before anything is uploaded. Such anchors were saved before and almost never resolved; the platform now refuses them too.
- **`hostCloudAnchor()` returns `diagnostics`** on success and on that refusal, with `storedFeatures` against `minStoredFeatures` and `recommendedStoredFeatures` (300). Below the recommended count an anchor resolves unreliably, so an app can ask for another scan.
- **A resolve's 30 s window stops while the app is paused** and carries on when it returns, instead of timing out as soon as the app comes back.
- **Resolve reports and hosted anchors carry the real Spatial version** (1.5.1), not "1.4.0".

### Fixed

- **iOS:**
  - `ViroVRSceneNavigator` and `ViroSceneNavigator` draw again: a mono GL view, every scene kept, and their resources cleared on teardown. `vrModeEnabled` no longer splits the view.
  - Closing a `Viro3DSceneNavigator` clears its materials, so the next session's materials are not black.
  - A cancelled pan ends the drag instead of moving it; a cancelled pinch or rotation ends like a lifted finger.
- **Android:** a touch taken by a scroll view or a system gesture ends the drag with no click; mounting or unmounting a `ViroGameLoop` mid-frame no longer races the render thread.
- **Web:**
  - `shaderOverrides` reach a node's children only on `Viro3DObject`, as on iOS and Android.
  - `Viro3DObject` replaces its model when `source` changes, and its animations, morph targets, masks and materials apply to the new one.
  - A `ViroFlexView` background takes the light and shadow masks; a hidden `ViroARImageMarker` takes no place in the row of prints.
  - A shader that fails to compile is skipped and logged instead of taking the page down.

### Check when upgrading

- **Hosts below 100 stored features now fail** with `ErrorHostingInsufficientVisualFeatures`. Ask the user to scan more of the area and host again.
- **Web: the `shaderOverrides` fix needs `@reactvision/viro-web-renderer` 1.5.1** (the peer range moves to `^1.5.1`).

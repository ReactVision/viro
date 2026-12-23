# Release Notes

## v3.6.0

**Phones, Vision Pro and Quest can share one co-location room through a VPS location, Android records AR sessions and runs the object detector without costing camera frames, a late `stopRecording()` returns the real result, and fixes for auto-lock on iOS and camera refusals on Android 17.**

### Co-location across device families

- **`vpsLocationFrameSource(locationId, options)`** gives every device the same frame: the VPS location's map. Phones join by image, through the `<ViroVPS>` the app has mounted; Vision Pro joins by geometry from ARKit's scene mesh; Quest joins by geometry from the planes the app passes in. Every path uses the room key `vps:<locationId>`, and `path` says which one was taken. The web is not supported yet.
- **`registerGeometryInLocation()`** and the helpers behind it (`vpsGeometryFrameSource`, `encodeRVWM`, `worldMeshFromPlanes`, `frameFromMapTransform`, `visionOSSceneMeshCapture`, `planesMeshCapture`, `geometryRefusalMessage`) are exported for apps that build their own flow. A refusal comes with a reason the user can act on.
- **visionOS:** `sceneMeshStart`, `sceneMeshState` and `sceneMeshSnapshot` on `ViroVisionOSModule` read the room from scene reconstruction, started only when asked.
- **`getVPSLocalization()` returns `worldFromMap`** once converged.

Joining by geometry needs a VPS server with geometry registration turned on and a location whose map was built with a mesh.

### Performance

- **Android: AR session recording runs off the render thread.** A Pixel 6 Pro records at 30 fps in a release build (26 to 27 before), with no frames lost at the start and no frame recorded twice.
- **Android: `ViroObjectDetector` asks only for the frames it uses,** and they are converted off the render thread: about 3 conversions a second instead of 23, the camera at 30 fps (25 to 27 before), and more detections, since inference no longer competes with conversions it throws away.

### Recording

- **A `stopRecording()` that arrives after its AR screen has closed returns the recording's result** on Android and iOS, instead of a failure.
- **Android: a scene torn down mid-recording stops its own recording,** and the torch goes off.

### Fixes

- **iOS: the phone auto-locks again after a Viro view closes.**
- **Android 17: a camera refused for good is reported** instead of leaving the scene black.
- **Android: a `ViroGeometry` no longer disappears** when its node's origin leaves the view.
- **Android: a hit test that arrives during teardown resolves with no hits** instead of crashing.

# Release Notes

## v3.7.0 (unreleased)

**The AR camera opens up: torch, zoom, its images with their pose, and its focal length. New: measuring real things, body tracking and 120 frames a second on iOS, and Draco models. The Android world mesh is more accurate, and many Android crashes on entering and leaving scenes are gone.**

### The AR camera

On `arSceneNavigator`, for iOS and Android:

- **`setTorchEnabled(true)`** turns the torch on while AR runs. iOS 16 and later, and Android.
- **`setCameraZoom(2)`** zooms in up to 10 times. The camera image and the scene grow together, and taps, hit tests and occlusion follow. It crops the image; it does not change lens.
- **`captureCameraFrame()`** gives the camera's image without the scene, as a JPEG file, base64 or raw pixels, with its intrinsics, pose and time.
- **`startCameraFrames(options, onFrame)`** hands those images to the app while AR runs, up to 30 a second, for reading text or codes or for a model of your own.
- **`getCameraIntrinsics()`** gives the focal length and principal point in pixels.

### New

- **`ViroMeasure`** measures real things: points on surfaces, the lines between them and their lengths, in metric or imperial units.
- **iOS: body tracking.** `bodyTrackingEnabled` and `onBodyTracking` on `ViroARSceneNavigator` give 17 joints of the person in the rear camera. It needs an A12 chip or later. Other iPhones, and Android, answer `supported: false`.
- **iOS: up to 120 frames a second** with `maxFrameRate={120}` on `ViroARSceneNavigator` and `Viro3DSceneNavigator`. The default stays at 60, and so does the camera image in AR.
- **GLB and glTF models with Draco compressed meshes load** on every platform.
- **`chromaKeyFilteringThreshold` and `chromaKeyFilteringSmoothing`** set how much a chroma key removes and how soft its edge is.
- **`worldMeshConfig.debugDrawColor`** sets the color of the world mesh wireframe.

### World mesh and physics

- **Android: the mesh follows the room more closely.** On a recorded walk through one room (Pixel 6 Pro), the points within 10 cm of it went from 52% to 85%.
- **The wireframe no longer slows the camera,** has up to 30,000 lines and holds still as the room grows.
- **Fast and small objects stop at walls, floors and the world mesh** instead of passing through.
- **Saving a mesh no longer freezes the app,** and one made from depth has about a third of the triangles.
- **Android: depth comes back after ARCore loses tracking,** and changing `worldMeshConfig` keeps the room.

### Fixes

- **Android: entering and leaving scenes.** No more crashes when one AR screen replaces another, when a screen closes while its files load, or after a scene with looping model animations. A `Viro3DSceneNavigator` draws again after another screen covered it.
- **iOS and Android: a `ViroARCamera` no longer pins the AR world to the phone.**
- **iOS: taps and gestures land under the finger in landscape.**
- **iOS: Viro no longer changes how the whole app removes its views,** so other views keep their gestures and interactions.
- **iOS: a screenshot no longer freezes the camera,** and planes and markers survive turning `frontCameraEnabled` on or off.
- **iOS: `ViroObjectDetector` sees the picture the right way up,** and finds more objects.
- **Models with large textures no longer stop the scene while they load,** and a damaged file calls `onError` instead of crashing.
- **Android: a plane's `vertices` and `center` match its anchor.**
- **Web: a camera's children turn with the view in AR,** and `ViroARSceneNavigator` warns about props browsers cannot give.

### Check when upgrading

- **Textures on a `ViroSphere` are no longer mirrored seen from outside.** If you mirrored the picture to make up for it, stop. If you look at a texture from inside a sphere with a `cullMode` of `None` or `Front`, set `facesOutward={false}`. 360 images and videos look the same.
- **iOS: `boundingBox` of `ViroObjectDetector` is upright in portrait.** Remove any code of your own that turned it. `screenBoundingBox` and `worldPosition` did not change.
- **Android: the scene of a `Viro3DSceneNavigator` starts over after another screen covered it.** Keep state you need outside the scene.
- **Android: lists inside a cloud or geospatial anchor are arrays,** as on iOS. Remove any `JSON.parse` of `tags` or `assets`.
- **120 frames a second without the Expo plugin** needs `CADisableMinimumFrameDurationOnPhone` set to true in Info.plist.
- **Code that measures a room from a saved mesh's vertices** has to weigh by area: they are no longer evenly spread.
- **Web:** Draco, the chroma key range and the sphere texture need the `@reactvision/viro-web-renderer` released with this version.

# CHANGELOG

## Unreleased

### Added

- **GLB and glTF models with Draco compressed meshes load (`Viro3DObject`, `KHR_draco_mesh_compression`).** On Android, Quest, iOS and visionOS (`viro_renderer-release.aar`, `ViroKit`), and on the web with a `@reactvision/viro-web-renderer` that has the decoder. They used to fail to load. Draco's licence is in `THIRD-PARTY-LICENSES.md`, which now ships in the package.
- **The world mesh wireframe can have any color (`worldMeshConfig.debugDrawColor`).** The lines `debugDrawEnabled` draws were always red, which is still the default. iOS and Android (`viro_renderer-release.aar`, `react_viro-release.aar`, `ViroKit`, `libViroReact.a`).
- **The AR camera's focal length can be read (`arSceneNavigator.getCameraIntrinsics()`, #404).** Resolves the focal length and principal point in pixels of the camera image (`fx`, `fy`, `cx`, `cy`), with that image's `width` and `height`. iOS and Android (`viro_renderer-release.aar`, `react_viro-release.aar`, `ViroKit`, `libViroReact.a`).
- **The torch can be turned on while AR runs (`arSceneNavigator.setTorchEnabled(true)`, #470).** It stays as set, also after the app comes back from the background, and answers why when it cannot: no torch, the front camera, or an old iOS. iOS 16 and later, and Android (`viro_renderer-release.aar`, `react_viro-release.aar`, `ViroKit`, `libViroReact.a`).
- **How much a chroma key removes can be set (`chromaKeyFilteringThreshold`, `chromaKeyFilteringSmoothing` in `ViroMaterials`, #76).** They were fixed at 0.1, which is still the default. iOS, Android and, with a newer `@reactvision/viro-web-renderer`, the web.
- **The AR camera's image can be read with its pose (`arSceneNavigator.captureCameraFrame()`, #21).** A JPEG file, base64 or raw RGBA pixels, without the scene, at the size asked for, with the intrinsics of that image, the camera's pose in the AR world and when it was taken. `displayRotation` says how far to turn it to be upright. iOS and Android.
- **An app can read the camera's images while AR runs (`arSceneNavigator.startCameraFrames(options, onFrame)`, #471).** For reading text or codes, or for a model of the app's own: up to 30 a second, 5 by default. The next image is taken once `onFrame` is done, so a slow reader does not build up a queue. Returns the function that stops it.
- **Real things can be measured (`ViroMeasure`, #217).** A component inside `ViroARScene`: `addPoint()` puts a point on the surface at the center of the view, or where the user tapped, and it draws the lines between the points with their lengths, in metric or imperial units. `undo()`, `clear()` and `onChange` with each length and the total in meters. The points go to detected planes or depth before feature points.
- **The AR camera can zoom in (`arSceneNavigator.setCameraZoom(2)`, #219).** From 1 to 10 times, for a button or a pinch. The camera image and the scene grow together around the center of the screen, and taps, hit tests, occlusion and the object detector's boxes follow. It crops the image, so tracking does not change. iOS and Android.
- **iOS: a person's body can be tracked (`bodyTrackingEnabled`, `onBodyTracking` on `ViroARSceneNavigator`, #220).** The rear camera gives 17 joints, from the head to the feet, with their positions in the AR world and the joint each hangs from, 30 times a second. It needs an A12 chip or later: other iPhones, and Android, get one call with `supported: false`. While it is on there is no LiDAR depth, world mesh or object detection.
- **iOS: a scene can be drawn at up to 120 frames a second (`maxFrameRate` on `ViroARSceneNavigator` and `Viro3DSceneNavigator`, #489).** iOS draws at 60 on a ProMotion screen unless the app asks for more, and still does by default. The Expo plugin adds the `CADisableMinimumFrameDurationOnPhone` key it needs; an app without the plugin adds it to its Info.plist. In AR the camera image stays at 60. Physics runs on elapsed time, so it does not change speed.

### Changed

- **The published JavaScript no longer repeats TypeScript's helpers in every file (`dist`, #672).** They come from `tslib`, a new dependency that installs with the package.
- **Android: the world mesh follows the room more closely (`worldMeshEnabled`, `viro_renderer-release.aar`).** The whole depth image goes into it, not a sample of its points, space the camera sees through is cleared, and doubtful depth needs a second image to agree. On a recorded walk through one room (Pixel 6 Pro), the points within 10 cm of the mesh went from 52% to 85%. `stride` and `minConfidence` no longer apply there; `maxDepth` does.
- **A saved world mesh made from depth has far fewer triangles (`snapshotWorldMeshToFile`).** A recorded room went from 506,000 to 153,000 with the same accuracy. Its vertices are no longer evenly spread, so code that measures a room from them has to weigh by area. Meshes from LiDAR are as before.
- **The world mesh wireframe is finer and holds still (`debugDrawEnabled`).** Up to 30,000 lines instead of 6,000, and they stay in place as the room grows.
- **Fast and small physics bodies stop at walls, floors and the world mesh.** They could pass through anything thin. In a bench test of drops onto a scanned floor, 62% of 5 cm balls fell through; now none. Objects of 3 cm and less still can.
- **iOS and Android: a model with large textures no longer stops the scene while it loads (`Viro3DObject`).** Four 4096 px textures held it for about half a second; now 2 ms.

### Fixed

- **iOS: Viro no longer changes how the whole app removes its views (`VRTFabricCrashFix`, #593).** The fix for the crash of #324 replaced `removeFromSuperview` and the private `_containsView:` of every `UIView`, so views of the app or of other libraries lost their gesture recognizers and interactions when they were moved. Only Viro's views do it now.
- **iOS: planes, image markers and object markers survive turning `frontCameraEnabled` on or off.** They were forgotten, and mounting a `ViroARObjectMarker` with the front camera crashed.
- **Web: a `ViroCamera`'s children turn with the view in AR (`ViroCamera.web`), and so do a `ViroARCamera`'s.** They stayed where the scene started, so content attached to the camera left the view on the first turn. As on native, the device's rotation is copied to the children while the camera is active.
- **Web: `ViroARSceneNavigator` says when a prop asks for something browsers do not give.** `occlusionMode`, `depthEnabled`, `depthCaptureEnabled`, `depthDebugEnabled`, `worldMeshEnabled`, `semanticDebugEnabled`, `numberOfTrackedImages` and `frontCameraEnabled` were dropped without a word; each now logs one warning when it is turned on.
- **iOS: `ViroObjectDetector` sees the camera picture the right way up (`VRTObjectDetectorView`, `libViroReact.a`).** Held in portrait, the model was given the picture turned by 180°, so it missed objects it knows upright, and `boundingBox` was turned with it. `screenBoundingBox` and `worldPosition` were right and stay as they were. Remove any code of your own that turned `boundingBox` back. On 117 frames of five iPhone recordings, YOLO26n found 415 objects instead of 276.
- **Android: closing a scene releases its components, and no longer crashes later when it had looping model animations (`VRTComponent`, `VRTManagedAnimation`).** On a screen that animates out (a native stack's default), Android keeps a removed view's parent set, so Viro took its views for still attached and never tore them down. Their native objects stayed until a garbage collection, and a looping clip that finished after it restarted on a freed node (`SIGSEGV` in `Node_nativeGetAnimationKeys`), usually a few seconds into the next scene.
- **Android: removing a component while its files are still loading no longer crashes (`ViroSkyBox`, `ViroImage`, `ViroAnimatedImage`, `Viro3DObject`, `ViroMaterialVideo`, `viro_renderer-release.aar`).** An image, GIF or model whose load ended after its component was gone could crash the app, and so could changing a `ViroMaterialVideo` whose video another component had released. A skybox with a face that had failed or was still downloading threw while it was removed, which could stop the app from opening a scene again. One removed just as its last face arrived crashed the app.
- **Android: replacing one AR screen with another no longer crashes (`ViroARSceneNavigator`, `viro_renderer-release.aar`).** Both screens used the camera until the old one was gone, and ARCore closed the app: "Session has been closed; further changes are illegal", or a segfault on one of its threads. Only the newest AR view runs now: the older one shows its last picture while the screens change, and gets the camera back if the newer one closes first.
- **Android: an AR screen closed right after it was paused or resumed no longer crashes (`viro_renderer-release.aar`).** It happened when one AR screen replaced another just after the camera permission dialog.
- **Android and iOS: saving a world mesh no longer freezes the app (`snapshotWorldMeshToFile`).** The mesh was simplified and written on the main thread, up to about 0.4 s for a large room on a Pixel 6 Pro. That now happens in the background, and the promise resolves as before.
- **Android: a `Viro3DSceneNavigator` draws again after another screen has covered it (`react_viro-release.aar`).** Native-stack navigation takes a covered screen out of the window, which closed the renderer for good, so going back showed a black view. It now mounts again, as `ViroARSceneNavigator` does; the scene starts over, so state kept inside it is lost.
- **Android: lists inside a cloud or geospatial anchor are arrays (`ARSceneNavigatorModule`).** `tags`, `assets` and any other nested list reached JS as a string of JSON, where iOS returned an array.
- **iOS: a component mounted before a sibling that is already there is drawn under `Viro3DSceneNavigator` and `ViroVRSceneNavigator` too (`VRTFabricCrashFix`, `libViroReact.a`).** The 3.5.0 fix was installed only when an AR navigator was created, so in an app that had not opened an AR scene yet the component was still never added to its parent and drew nothing. It is now installed with the first Viro view, on visionOS as well.
- **iOS: taps and gestures land under the finger in landscape (`ViroARSceneNavigator`, `ViroKit`, #518).** In landscape, or in an AR view that does not fill the window, they hit the scene at another point, so `ViroARPlaneSelector` placed its content away from the tap.
- **iOS and Android: a `ViroARCamera` no longer pins the AR world to the phone (`ViroKit`, `viro_renderer-release.aar`, #636).** While it was mounted the view turned with the phone but did not move, so content kept its distance from it. The camera's children follow the phone.
- **A texture on a `ViroSphere` is no longer mirrored seen from outside (`ViroKit`, `viro_renderer-release.aar`, #511).** A globe showed its continents reversed. **This changes existing apps:** one that mirrored its picture to make up for it has to stop, and one that looks at a texture from inside a sphere with a `cullMode` of `None` or `Front` should set `facesOutward={false}`. Spheres that already set it, 360 images and videos, and portals look the same. On the web it needs a `@reactvision/viro-web-renderer` built with it.
- **iOS: taking a screenshot no longer freezes the camera for several frames (`takeScreenshot`, `ViroKit`).** The picture is compressed and written in the background, and the promise resolves once the file is there.
- **The world mesh wireframe no longer slows the camera (`debugDrawEnabled`).** A room-sized mesh ran at about 5 frames a second on a Pixel 6 Pro; now at the camera's 30.
- **Android: objects collide with the world mesh on slower devices too.** The physics shape of each mesh was dropped when the next one arrived, so it could never be ready.
- **Android: changing `worldMeshConfig` keeps the room.** Turning the wireframe on or off put `voxelSize` and `maxMemoryMB` back to their defaults and started the mesh over.
- **Android: depth comes back after ARCore loses tracking.** The world mesh and occlusion could stop for as long as the session ran, and an old depth image could be used again, which grew surfaces that are not there.
- **Android: a plane's `vertices` and `center` match its anchor (`ViroARPlane`).** They moved away from it as the plane grew, by 25 cm in the middle case on a recorded walk.
- **A damaged, empty or cut-off GLB or glTF calls `onError` instead of crashing the app (`Viro3DObject`).**
- **Android: several copies of one bundled model can load at once, and downloaded models do not stay in the cache (`Viro3DObject`).** Eight copies mounted together crashed the app.

## v3.6.0 — 22 December 2026

Built on virocore 3.6.0 and Spatial 1.5.1, which ship in this package. The web build still takes `@reactvision/viro-web-renderer` `^1.5.1`.

### Added

- **Co-location across device families through a VPS location (`vpsLocationFrameSource`, `ViroVPSFrameSource`).** A VPS location's map is a frame phones, Vision Pro and Quest can share: phones join it by image, through the `<ViroVPS>` the app has mounted (`vpsVisualFrameSource`), and headsets by geometry. `vpsLocationFrameSource(locationId, options)` picks the path for the platform it runs on (image on a phone, with geometry as a fallback when the app gives a way to capture the room; ARKit's scene mesh on visionOS; the detected planes the app passes in on Quest) and every path uses the room key `vps:<locationId>`, so devices that joined each way meet in one co-location room. Its `path` says which one the last acquire took. The web is not supported yet.
- **Joining a VPS location by geometry (`ViroVPSGeometry`).** `registerGeometryInLocation()` sends this device's room mesh to the VPS server's `POST /vps/locations/{id}/register-geometry` and returns where this session's world sits in the location's map, or a refusal with its `reason` (`too-little-geometry`, `no-yaw`, `no-match`, `poor-fit`, `ambiguous`; `geometryRefusalMessage()` words it for the user). `vpsGeometryFrameSource` wraps it as a frame source and retries while the room needs more looking around. Helpers: `encodeRVWM`, `worldMeshFromPlanes`, `frameFromMapTransform`, `vpsLocationRoomKey`, `visionOSSceneMeshCapture` and `planesMeshCapture`. Needs a VPS server with geometry registration turned on and a location whose map was built with a mesh.
- **visionOS: the room's mesh from ARKit scene reconstruction (`ViroVisionOSModule.sceneMeshStart`, `sceneMeshState`, `sceneMeshSnapshot`).** Reconstruction starts only when asked, in a run of its own on the renderer's ARKit session, and the snapshot is the room so far as RVWM, in this session's world.
- **`getVPSLocalization()` returns `worldFromMap`** once converged: the location's map frame in this session's world, typed on `ViroVPSLocalizationResult`.

### Changed

- **Android: AR session recording and camera images for the object detector no longer cost camera frames (`viro_renderer-release.aar`).** Both did their per-frame work on the render thread; it now runs on other threads. On a Pixel 6 Pro a release build records at 30 fps (26 to 27 before), and the Detector Check runs at 30 fps (25 to 27 before).
- **Android: `ViroObjectDetector` asks only for the frames it uses.** It tells the renderer when it wants a camera frame (model loaded, no inference running, `maxFPS` interval passed), so about 3 frames a second are converted instead of 23, and inference no longer shares its cores with conversions it throws away.
- **npm: the package description and keywords** describe the library and its platforms.

### Fixed

- **A `stopRecording()` that arrives after its AR screen has closed returns the recording's result** on Android and iOS, instead of "AR scene not available" or "Invalid view type". The files were finished correctly by the teardown; the navigator, its module and `ViroARSceneNavigator` now remember the recording by navigator tag until it is stopped or another starts.
- **Android: a scene torn down mid-recording stops its own recording** (the torch goes off), and a stop racing the teardown no longer risks freed native memory (`viro_renderer-release.aar`).
- **Android: a hit test that arrives after the AR view is torn down resolves with no hits** instead of crashing with a `NullPointerException` (`ARSceneModule`).
- **Android: a repeated ARCore frame is not recorded twice,** and a recording from a cold start no longer loses frames near its start.
- **Android 17: a camera refused for good is reported,** so the scene's startup fails with the permission error instead of staying black (`viro_renderer-release.aar`).
- **Android: a `ViroGeometry` no longer disappears when its node's origin leaves the view.** Its bounds were cached while it was still empty.
- **iOS: the phone auto-locks again after a Viro view closes** (`ViroKit`). Auto-lock is off only while a Viro view is on screen, and the app's own setting is kept.

## v3.5.1 — 17 December 2026

Built on virocore 3.5.1 and Spatial 1.5.1, which ship in this package. The web build needs `@reactvision/viro-web-renderer` 1.5.1 or later (the peer range moves to `^1.5.1`) for `shaderOverrides` that stop at a node's own geometry.

### Added

- **`hostCloudAnchor()` returns the host's `diagnostics` on success and on a refusal for too few features (`ErrorHostingInsufficientVisualFeatures`), with the anchor's `storedFeatures` against `minStoredFeatures` and `recommendedStoredFeatures`.** An anchor that succeeds below the recommended count (300) resolves unreliably, so an app can ask the user to scan more and host again. `ViroScanDiagnostics` gains the three fields and now describes anchor-placed hosts too. Absent with the ARCore provider.

### Changed

- **A host that stores fewer than 100 features fails with `InsufficientFeatures`,** before anything is uploaded (ReactVisionCCA `Config::minStoredFeatures`). Such anchors were saved before and almost never resolved; the platform now refuses them too.
- **A resolve's 30 s window stops while the app is paused** (backgrounded, a permission dialog, Notification Centre) and carries on when it returns. It used to keep running, so a resolve left in the background timed out as soon as the app came back.
- **Android and Quest: moving many objects in a frame costs the main thread one pass over the scene (`viro_renderer-release.aar`).** Every position, rotation or scale set walked the whole scene to update its bounds.

### Fixed

- **Resolve reports and hosted anchors carry the real ReactVisionCCA version.** It was "1.4.0" in every build since 1.4.0.
- **iOS: closing a `Viro3DSceneNavigator` clears its materials and the frame-rate HUD forgets its view (`libViroReact.a`).** The navigator kept its own bridge reference that was never set, so its teardown skipped `clearAllMaterials` and the perf monitor, and a material drawn in one 3D session could be black in the next, as the AR navigator's already was not. It now uses the view's bridge.
- **iOS: `ViroVRSceneNavigator` and `ViroSceneNavigator` draw again (`libViroReact.a`).** Both still waited for the GVR view that was taken out of the renderer, so they had no render view and showed nothing, and each scene inserted after the first replaced the list of scenes, dropping the earlier ones. They now create a mono GL view, as `Viro3DSceneNavigator` does, once their props are set (so `hdrEnabled`, `pbrEnabled`, `bloomEnabled`, `shadowsEnabled` and `multisamplingEnabled` apply on `ViroVRSceneNavigator`), keep every scene, and on teardown clear the materials, take the view back from the perf monitor and delete its GL resources. `vrModeEnabled` no longer splits the view: the scene draws for one eye either way. visionOS is unchanged: the ImmersiveSpace draws the scene there.
- **Web: `shaderOverrides` reach a node's children only on `Viro3DObject`.** On every other node they reached the whole subtree, so an override on a `ViroNode` or a shape restyled its children too; on iOS and Android they apply to the node's own geometry, and only a model's reach its meshes. Needs a `@reactvision/viro-web-renderer` whose `setShaderOverrides` takes the `recursive` flag; an older one behaves as before.
- **Web: `Viro3DObject` replaces its model when `source` changes.** The new model was loaded next to the old one, and the effects that wait for a load (animations, morph targets, light and shadow masks, `materials` and `shaderOverrides`) did not run again for it. The previous model is now removed before the next one loads, as on iOS and Android, and those effects apply to the new model once it has loaded.
- **Web: a `ViroFlexView` background takes `lightReceivingBitMask` and `shadowCastingBitMask`.** The masks reached the container node only, not the background drawn under the children, so the background was lit and cast shadows as if it had none.
- **Web: a hidden `ViroARImageMarker` takes no place in the row of prints.** Under the virtual camera every marker kept a place, including one with `visible={false}`, an unknown or `Object` target, or a live camera, so the shown prints stood off centre and further away. Only a shown print counts now, and a hidden marker calls `onAnchorFound` once it is shown.

## v3.5.0 — 12 December 2026

Built on virocore 3.5.0, which ships in this package. The web build needs `@reactvision/viro-web-renderer` 1.5.0 or later (the peer range moves to `^1.5.0`) for the frame-rate cap, the pixel-ratio limit and shader overrides that can be cleared.

### Added

- **`shaderOverrides` on `ViroBox`, `ViroSphere` and `ViroQuad`, iOS and Android (`libViroReact.a`, `react_viro-release.aar`).** The prop was typed on every node but only `Viro3DObject` read it. On a shape it merges the named material onto the shape's own material, or onto its `materials`, and again whenever those change or the shape is rebuilt (a `ViroSphere` or `ViroQuad` resize).
- **Quest: `handOutline` on `ViroXRSceneNavigator` and `ViroVRSceneNavigator` draws the user's hands as a white outline over virtual content; `VRModuleOpenXR.setHandOutline(viewTag, enabled)` toggles it on a running scene (`viro_renderer-release.aar`, `react_viro-release.aar`).** As Horizon OS draws hands over its panels: the edges of the hand are white and its inside clear, in front of content and behind it, so a hand behind a card, a panel or a model still shows. Needs `passthroughEnabled` and `handTrackingEnabled`; it is independent of `handOcclusion`, which handles a hand in front of content, and uses the same hand geometry. Off by default.
- **`dragType="ReportOnly"`: a drag that moves nothing.** The node stays put and `onDrag` gets where a `FixedDistance` drag would take it, every 2 mm, for a scroll or swipe the scene draws itself; once the drag passes a small slop its release is not a click on the node it started on. iOS, Android, Quest and web. Needs the ViroKit, libViroReact and `viro_renderer-release.aar` built with virocore's `VRODragType::ReportOnly`.
- **Web AR: `arOptions.maxFrameRate` on `ViroARSceneNavigator`.** Draws at most that many frames a second while the AR session runs, and returns to every display frame when it stops. The camera and the pose change at the camera's rate, 30 on most phones, so a higher rate only smooths the scene's own animations and costs GPU time and heat. Default: no cap. Needs a `@reactvision/viro-web-renderer` with the `maxFrameRate` session option.
- **Quest: `requestSpaceSetup()` asks Horizon OS to run Space Setup.** Quest planes come only from the room model the wearer makes in Space Setup, so with no room `onAnchorFound` never fired and an app could only tell the wearer to leave and find Space Setup in Settings (an app can now offer a "Set up my room" button instead). It is on the `sceneNavigator` / `arSceneNavigator` a scene gets on Quest, on the Quest `ViroXRSceneNavigator` ref, on the `Viro3DSceneNavigator` ref (where it answers `unsupported`), and as `requestSpaceSetup(viewTag)` (with `VRModuleOpenXR.requestSpaceSetup(viewTag)` underneath) for apps that call the module themselves. It uses OpenXR `XR_FB_scene_capture`.
  - Resolves a `ViroSpaceSetupResult` and never rejects: `{ status: "completed" }`; `{ status: "failed", code }` with the OpenXR `XrResult` when the wearer cancels, the runtime refuses, or the headset view closes first (`XR_ERROR_SESSION_LOST`, -17); `{ status: "busy" }` while an earlier request waits; `{ status: "unsupported" }` before the VR scene has mounted, when the runtime does not offer the extension, and on iOS, Android phones, visionOS and the web (with one warning per process).
  - Only while the headset view runs: the request needs the OpenXR session, which exists only in VRActivity. Nothing starts a VRActivity to make it.
  - On `completed` the room is queried again at once, so the new planes reach `onAnchorFound`, `onAnchorUpdated` and `onAnchorRemoved` without the renderer's 5 s wait.
  - Call it from a button the wearer presses, and explain first why the app wants Space Setup. ViroReact never asks by itself. It needs the spatial data permissions the Quest plane path already declares and requests (`com.oculus.permission.USE_SCENE`, `horizonos.permission.USE_ANCHOR_API`); no new manifest entry.
- **`ViroSpaceSetupResult` type.**
- **Web: `ViroARImageMarker` stands a print in under the virtual camera.** The web tracker finds planes only, so on the web the marker drew nothing, and a preview with no camera (the navigator's `virtualCamera`, as in Viro Live) has no print to find either. Under the virtual camera the marker now draws the target's picture at its `physicalWidth`, upright in front of the starting camera at a distance that fills about half a portrait phone's view, calls `onAnchorFound` once the picture has loaded, and then shows its children.
  - Children sit in the anchor space a device gives them: the picture lies in the XZ plane, +Y comes out of its face and its top points toward -Z, so a scene written for a device lays out the same way.
  - A second marker stands beside the first. The print never moves or gets lost, so `onAnchorUpdated` and `onAnchorRemoved` do not fire.
  - With a live camera on the web the marker still draws nothing and warns once (there is no image recognition on the web), and an unknown or `Object` target warns once. Studio's image-triggered assets are still skipped on the web.
- **Types: `Viro2DPoint`, `Viro3DPoint`, `ViroRotation`, `ViroScale` and `ViroUVCoordinate` are exported** from the package root, so app code can type its own vertex and transform helpers.
- **iOS and Android: `vec2` shader uniforms.** They were set on the web only and ignored natively. They work in `materialUniforms`, in `updateShaderUniform`, in the node shorthand (`[x, y]`) and on `shaderOverrides` copies. Android needs the `viro_renderer-release.aar` built with virocore's new `Material.setShaderUniform(String, float, float)`.
- **Types: `transparencyMode` (`"AOne" | "RGBZero"`) and `shaderUniforms` on a `ViroMaterial`.** Both native bridges already read them; `shaderUniforms` is another name for `materialUniforms`.
- **`ViroSynth`: sound effects made in code, with no audio file.** `ViroSynth.play()` takes a preset (`"tap"`, `"pop"`, `"success"`, `"error"`, `"whoosh"`) or tones: a frequency with an optional slide, duration, volume, waveform (`sine`, `square`, `triangle`, `sawtooth`, or `noise` through a low-pass), attack, release and delay. `setVolume` and `setMuted` act on every synth sound. The samples are made in JS and played through the streaming audio player, so it works on iOS, Android, Quest and the web with no native change. Overlapping sounds are mixed; sounds are mono and not positioned in the scene. Types: `ViroSynthPreset`, `ViroSynthTone`, `ViroSynthWaveform`.
- **UI kit: cards, text, buttons and controls for scenes.** `ViroUICard`, `ViroUIPanel`, `ViroUIRow`, `ViroUIColumn`, `ViroUISlot`, `ViroUITitle`, `ViroUIText`, `ViroUIButton`, `ViroUIIconButton`, `ViroUIIcon`, `ViroUIImage`, `ViroUIToggle`, `ViroUISlider`, `ViroUIDropdown`, `ViroUIScrollView`, `ViroUIProgressBar`, `ViroUIPressable` and `ViroUILightRig`, built from viro's own components, so they draw the same on every platform. The `ViroUI` object holds the kit's sizes, `THEME`, draw `ORDER` and material helpers: `roundedRect`, `circle`, `ring`, `flat`, `lit` (untextured PBR), `hit` (takes taps, draws nothing), `pbr`, `surface(name)` (21 PBR surfaces such as oak, marble and silver, whose colour, normal and roughness maps are drawn in code, so a scene needs no texture files) and `sky()` (a 360 sky for `Viro360Image`).
  - A `ViroUICard` or `ViroUIPanel` with no `height` stacks its children and grows to fit them; a part that sticks out of its card logs a `[Viro kit]` warning.
  - `<ViroUICard lit>` is a PBR slab that takes the scene's lights and casts their shadows, with a soft shadow under it.
  - `readFrom` on a `ViroUICard` scales it for the distance it is read from (it is drawn for 2.2 m); `movable` adds a grab bar that drags the card around the viewer at a fixed distance. `resizable` adds a handle at each corner: drag one to resize the card while the opposite corner stays put, and its parts are laid out again across the new width (`minWidth`, `onResize`).
  - `ViroUIScrollView` shows a window onto rows taller than it, cut off at its edges: swipe the rows or drag its scrollbar. A swipe is not a tap on the row it started on. A `ViroUIDropdown` of more than five options shows five and scrolls.
  - `ViroUI.setTheme("highContrast")` swaps every part's palette (`ViroUI.THEMES` holds `dark` and `highContrast`; a partial palette changes some colours). `ViroUI.useTheme()` gives a scene's own parts the current colours and material names, and `ViroUI.useLayer()` the draw order to use inside a scroll view.
  - `ViroUIIcon` has 21 line icons and a status `dot` in success, warning and danger tones.
  - `ViroUI.sprite(name)` is a white particle sprite drawn in code (`soft-dot`, `spark`, `star`, `ring`, `confetti`) for a `ViroParticleEmitter`'s `image`, tinted by `particleAppearance`'s colour. `ViroUI.planet("saturn")` is Saturn's map for a `ViroSphere`, and `ViroUI.planet("saturn-rings")` its rings for a flat `ViroQuad`. Both return a PNG data URI, so a scene needs no image file for them.
  - Importing the package registers the kit's materials and animations, all named `viroUI*`.
  - Types: a `<Component>Props` type for each component (`ViroUICardProps`, `ViroUIButtonProps`, ...), `ViroUITone`, `ViroUIIconName`, `ViroUISurfaceName`, `ViroUISpriteName`, `ViroUIPlanetName`, `ViroUIPalette`, `ViroUIThemeName`, `ViroUIThemeState`, `ViroUIMaterials`, `ViroUIMaterialRole`.
- **17 example scenes built with the UI kit** in `examples/scenes` in the repository (not in the npm package), with their house style in `STYLE.md`. They are the templates and samples reactviro-mcp serves.

### Changed

- **Web AR: the canvas is drawn at a pixel ratio of at most 2.5.** `ViroARSceneNavigator` on the web sized its canvas by the full `devicePixelRatio`, 3 to 3.5 on recent phones, and at that size a phone's GPU could not draw the camera feed and the scene in one display frame. On a Pixel 6 Pro in Chrome the scene went from 50 to 53 frames a second with 6 to 10 dropped to 60 with none dropped. The camera picture is unchanged (the camera delivers fewer pixels than the canvas has); 3D edges and small text are a little softer, and `takeScreenshot` images are the canvas's new size. Pass `webRendererOptions={{ maxPixelRatio }}` for another limit; needs a `@reactvision/viro-web-renderer` with the `maxPixelRatio` option, and is ignored by an older one. `Viro3DSceneNavigator` and `ViroSceneNavigator` are unchanged.
- **Web AR: the session stops while its page is hidden.** `ViroARSceneNavigator` closes the camera and shows Start AR again when the tab or browser goes to the background, and a tap starts it again. The tracker lost the world while no frames were drawn anyway, and Chrome on Android kept a hidden tab's camera open, so a second AR tab stayed on "Starting…" for good. Replay sessions (`arOptions.playback`) are left running.
- **Web AR: the tracking chip says what to do.** While tracking is limited it reads "Move your phone slowly from side to side", "Point at a surface with more detail", "More light is needed to track" or "Move your phone more slowly" by the tracker's reason, and "Tracking limited" when there is none.

### Fixed

- **Android: reopening a scene no longer stalls while every material is rebuilt (`react_viro-release.aar`).** A material's textures belong to the GL context of the renderer that drew it, so after a navigator closed, the first material lookup rebuilt every material the app had ever registered, on the UI thread. That grew with the app: 88 materials took about 0.7 s on a Pixel 6 Pro. Each material is now rebuilt on its first lookup after the close, so a scene rebuilds only what it uses (two materials, 0.1 to 0.2 s, in the same test).
- **Web: `shaderOverrides` follow `materials`, rebuilds and removal.** Removing the prop left the overrides on; a `materials` change on a `ViroBox`, `ViroSphere` or `ViroQuad` dropped them, and so did a sphere or quad resize; and a `Viro3DObject` given both lost its `materials` colour, because the web merged `materials` as one more override and only the last one applies. The overrides now merge onto the current `materials`, again after each change and rebuild, a model's `materials` sit underneath its override as on iOS and Android, and removing the prop puts the materials back. Needs a `@reactvision/viro-web-renderer` with `setShaderOverrides`; an older one behaves as before.
- **Android: `shaderOverrides` stay on a `Viro3DObject` that also has `materials` (`react_viro-release.aar`).** A later `materials` change replaced the overridden meshes and nothing applied the overrides again, and on geometry at the model's root the overrides started from the stale materials list and replaced the `materials` prop's look. The overrides now merge onto the `materials` prop's merge, again whenever it changes, and clearing them gives the meshes the `materials` merge back, as iOS already did. On iOS (`libViroReact.a`, not run), a `materials` prop first set after the overrides no longer saves the overridden meshes as the model's own materials.
- **Android: a node whose material is still being registered no longer stays white (`react_viro-release.aar`).** `createMaterials` builds materials on the native modules thread while nodes take their `materials` prop on the UI thread, and two races left a node with the default material for good. A node that mounted before its material was registered failed with "Material [name] not found" and was never retried; it now takes the material when registration finishes, and logs a warning instead. And on a scene's second open the rebuild of every material could meet a registration from the other thread and throw, which dropped the prop; the material map is now read and written under one lock.
- **iOS: "[Viro] Display FPS" in the React Native dev menu shows the frame-rate HUD again (`libViroReact.a`).** The navigators handed their view to the perf monitor through `bridge.perfMonitor`, a category on `RCTBridge` that the new architecture's `RCTBridgeProxy` does not reach, so the monitor never had a view and the menu item did nothing. The navigators now reach the module directly, a scene opened while the HUD is on shows it too, and a navigator's teardown takes its view back from the monitor. The `RCTBridge` categories `perfMonitor` and `materialManager` are removed, along with the navigators' material reloads at init, which went through `materialManager` and never ran, and `VRTMaterialManager`'s `reloadMaterials`, which nothing calls.
- **iOS: a material drawn in one `ViroARSceneNavigator` or `Viro3DSceneNavigator` session is no longer black in the next (`libViroReact.a`).** On the new architecture the navigator's `bridge` is an `RCTBridgeProxy`, which drops `[bridge materialManager]` (a category on `RCTBridge`) and returns nil, so the material clear at teardown never ran. A material kept the textures its first session uploaded, and their GL names belong to that session's context, so every node using it in a later session sampled black. The teardown clear now reaches the module, and a material is rebuilt from its JS definition the next time a node asks for it. `ViroMaterials.deleteMaterials` now forgets the definition too, so a deleted material is not rebuilt. A value set with `ViroMaterials.updateShaderUniform` no longer outlives the session, as on Android.
- **Android: a `ViroPolygon` no longer flashes white when another prop changes (`react_viro-release.aar`).** The bridge marked the polygon's shape as changed and never cleared the mark, so every later prop update, such as a hover swapping its `materials`, threw the polygon away and built a new one, which drew one frame with the default white material before its materials arrived. The mark is now cleared once the shape is built, and the same vertices or holes sent again do not set it. Any node given new geometry (a polygon whose shape really changes, as at every step of a card resize) now gets its materials before the geometry is attached, so it no longer draws that white frame either.
- **iOS: `materialUniforms` given as Android's shorthand no longer crash.** A dictionary entry that was a number or an array (`{ glow: 0.5, tint: [1, 0, 0] }`) was read as `{type, value}` and threw an unrecognized selector while the materials loaded, and again on every navigator mount. iOS now reads the shorthand as Android does (a number is a float; 2, 3, 4 or 16 numbers are a vec2, vec3, vec4 or mat4), and skips an entry with no name or type, or a value of the wrong kind, instead of crashing.
- **iOS: shader uniform type names ignore case, as on Android.** `"Float"` or `"VEC3"` was dropped silently. The type is also now the one named, as on Android: iOS picked vec3 or vec4 by the array's length, so a `vec4` given 3 numbers is now skipped, and a `vec3` given 4 numbers sets a vec3 from the first 3.
- **iOS: an image that fails to load no longer crashes the app.** A missing file, a failed download or an undecodable image reached `setObject:nil` and threw. The texture is now skipped with a warning, as on Android, for material textures, `sampler2D` uniforms and each face of a `reflectiveTexture` cube map (a cube map with a missing face is skipped whole).
- **Android: the last value of a fast run of `updateShaderUniform` calls reaches `shaderOverrides` models.** Updates to the same uniform less than 30 ms apart were dropped on the overridden copies, with nothing sent later, so an animation's final value could be lost until the next update. The throttle is removed; each update was a few cheap native calls.
- **Android: `shaderModifiers` and `materialUniforms` node props apply on a node with a `materials` prop.** The props were applied over the geometry's materials as its Java list gave them, but the `materials` prop puts copies on the geometry natively and leaves that list as it was, so on a `ViroBox`, `ViroSphere` or `ViroQuad` with `materials` the props did nothing, and after a `materials` change they would have gone back onto the old materials. They now start from the `materials` prop's materials, and are applied again when an `updateShaderUniform` on one of those materials refreshes the node.
- **Android: a `sampler2D` uniform update reaches `shaderOverrides` models.** It was set on the registered material only.
- **A `sampler2D` uniform reaches a node with a `materials` prop (`viro_renderer-release.aar`, ViroKit, virocore `VROMaterial`).** The node draws copies of the registered materials, and a copy left the texture uniforms out. On Android a `sampler2D` set in `materialUniforms` or by `updateShaderUniform` never reached such a node; iOS copies left them out the same way.
- **Android: `ViroMaterialVideo` no longer throws when it unmounts, and `seekToTime` works, in a new-architecture app.** `ViroVideo`, `Viro360Video`, `ViroMaterialVideo`, `ViroSound`, `ViroSpatialSound` and `ViroSoundField` sent their commands through `NativeModules.UIManager`, which the new architecture (every React Native 0.88 app) does not create. They now go through `UIManager` from `react-native`, by the command ids the view managers take.
- **A video on a texture slot other than `diffuseTexture` no longer crashes.** On iOS the video was put on its slot, but loading it read the diffuse slot and crashed on a null texture; it now plays on its slot, and `ViroMaterialVideo` controls it. An emission map is multiplied by `emissionColor`, which is black unless set, so an emission video needs `emissionColor` too. One video plays per material: the diffuse one, or else the first on another slot. On Android the renderer samples a video on the diffuse slot only, and a video on `emissionTexture`, `specularTexture` or `normalTexture` built a `VideoTexture` from a null address and threw, which dropped the node's materials or crashed; it is now left off with a warning.
- **Android: a video plays on `emissionTexture` (`viro_renderer-release.aar`, `react_viro-release.aar`, virocore `VROShaderFactory`).** Only `diffuseTexture` took a video; one on `emissionTexture` was left off with a warning. It now plays there, as on iOS, and `ViroMaterialVideo` controls it. The emission term exists only on a lit material (not `Constant`), and the map is multiplied by `emissionColor`, which is black unless set. One video plays per material: the diffuse one, or else the emission one. A video on `specularTexture` or `normalTexture` is still left off with a warning.
- **Web: several `ViroARImageMarker` stand-in prints all start in view.** Each print was placed from its own width only, so a second, smaller print stood beside the first at its own nearer distance, off the edge of a phone's starting view. The prints now stand side by side in one centred row, a quarter of the widest print apart, at one distance that fits the row in the view. A single print is placed as before. A print that moves because another was added or removed fires `onAnchorUpdated`.
- **Web: `shadowCastingBitMask` and `lightReceivingBitMask` apply to the node only, as on iOS and Android.** The web set them on the node and all its children, so a scene that looked right in a web preview cast or dropped shadows differently on a phone. `Viro3DObject` still applies them to its loaded model, as native does, now again once the model has loaded.
- **Android release builds no longer crash on `ViroGameLoop`'s first frame (`consumer-rules.pro`, `react_viro-release.aar`).** virocore calls `VRTGameLoopView`'s `notifyUpdate`, `notifyLateUpdate` and `notifyFixedUpdate` by name every frame, and nothing in Java calls them, so R8 removed them and the app died with `NoSuchMethodError` from `Renderer.nativeDrawFrame`. Expo 58 turns R8 on for release builds, so every release app using `ViroGameLoop` crashed. The library's consumer rules now keep the three methods.
- **Quest: while dragging, the controller laser ends at the grab point (`viro_renderer-release.aar`, virocore `VROInputControllerOpenXR`).** It ended at the dragged node's origin, so dragging a large node grabbed away from its centre pointed the laser away from where the controller aimed.
- **Android release builds without the AR `xRMode` build again (`consumer-rules.pro`, `react_viro-release.aar`).** The renderer references ARCore's `ArCoreApk`, and an app whose `xRMode` leaves out `AR` (a Quest-only or GVR-only app) does not ship ARCore, so R8 stopped the release build with `Missing class com.google.ar.core.ArCoreApk`. The consumer rules now tell R8 not to warn about ARCore classes; nothing calls them outside AR mode.
- **iOS: a Viro component mounted before a sibling that is already there is drawn (`VRTFabricCrashFix`, `libViroReact.a`).** React Native's interop layer adds a new child to a legacy view at once only when it is the last child; at any other index it waits for the parent's next `finalizeUpdates`, which runs only when the parent's own props change. So a node that appeared ahead of one that stayed (a card shown while a later effect node was still mounted, a selection ring among its siblings) was never added to its parent and drew nothing, with no error. A Viro parent now takes the child at once at any index it holds.
- **Android: `materials` on a `Viro3DObject` reaches a GLB's meshes (`react_viro-release.aar`).** A glTF model keeps its geometry on child nodes, and the Android bridge set `materials` on the root node only, which has no geometry, so the prop changed nothing a model draws. iOS already merged the material onto each mesh. Android now does the same: every mesh keeps its own material and takes the first material's lighting model, the properties its author named (a `diffuseColor` leaves the model's texture in place) and its shader modifiers. Only the first material is used, as on iOS.
- **`ViroPortal` takes any child as its window, not only a `Viro3DObject` (`react_viro-release.aar`, `libViroReact.a`).** The renderer draws whatever geometry is under the portal as the window, but the Android bridge threw `IllegalStateException` on any other child, so a `ViroQuad` window crashed the app as the scene opened, and iOS logged an error. The web renderer already took any child.
- **Android: leaving a scene with a `ViroGameLoop` no longer crashes (`viro_renderer-release.aar`, virocore `VROGameLoop_JNI`).** Unmounting the navigator tore the game loop view down after its ViroContext was disposed, and `nativeDestroy` read the context's dangling native ref (SIGSEGV).
- **`ViroParticleEmitter`'s `spawnBehavior.emissionBurst` takes one burst or an array of them.** It was typed as one burst while both bridges read an array: Android threw `UnexpectedNativeTypeException` on the main thread and the app died when the emitter mounted, iOS logged an error and dropped the burst, and the web dropped it silently. The component now sends native an array either way, the Android bridge checks the type and reads a single burst too instead of throwing, iOS reads a single burst, and the web takes one as well. The Android half needs `react_viro-release.aar` rebuilt.
- **A `ViroParticleEmitter` explosion centred on its own spawn point draws its particles (`viro_renderer-release.aar`, virocore `VROParticleEmitter`).** With the default point `spawnVolume` and an `explosiveImpulse` at `[0, 0, 0]`, every particle sat on the explosion's centre, its speed was the impulse divided by a distance of zero, and its position became NaN, so nothing was drawn. Such a particle now leaves in a random direction.
- **Android AR and 3D scenes: taps, quick drags and pinches on scene nodes are no longer dropped (`viro_renderer-release.aar`, virocore `ViroTouchGestureListener`).** A finger that rested 50 ms or more without moving was released with no tap, so a deliberate press on a button did nothing; a quick flick began its drag where the finger was 50 ms in, off the node it started on; and a two-finger pinch that moved within 50 ms became a one-finger drag. See virocore's changelog.
- **Android: a prop update after a navigator left the window no longer crashes the app (`react_viro-release.aar`).** A `Viro3DSceneNavigator` (or any navigator) tears its scenes down and disposes its renderer when its view is detached, for example when a native stack screen is pushed over it, while React keeps the views. The next prop update, such as a `ViroOrbitCamera` `position` change from a drag after going back, reached the disposed camera and threw a `NullPointerException` in `VRTCamera.onPropsSet`, which shut React Native down. Prop updates now skip components that were torn down, and the cameras check for a disposed native camera. The detached navigator still does not draw again: unmount it while its screen is covered and mount it on return.
- **Types: `ViroQuad` `uvCoordinates` is one `ViroUVCoordinate`, four numbers `[u0, v0, u1, v1]`,** not an array of them. iOS logs "Expected 4 numbers" for anything else and the web falls back to `[0, 0, 1, 1]`, so the form the old type asked for, `[[0, 0, n, n]]`, type-checked and did not tile on any platform.
- **Types: `ViroPolygon` `holes` is optional;** a polygon without holes needs no `holes={[]}`.
- **Types: `ViroGeometry` `triangleIndices` is `number[][]`,** one index list per submesh with three indices per triangle, not `Viro3DPoint[]`.
- **Web: a flicked Dynamic body keeps its speed on a slow page.** A dragged body was let go with the speed of the frames drawn in its last 80 ms, and on a page drawing fewer than 10 frames a second the release came a frame after the last move, so every flick dropped the body in place. The drag now also samples on each pointer move, dates samples by the event's own time, ignores frames drawn after the release and reads the position 80 ms back between the samples on either side.
- **Android: an image texture whose URL has "mp4" in it loads as an image (`react_viro-release.aar`).** Any texture path containing `mp4` was taken for a video, so `https://mp4cdn.example.com/wood.jpg` or `/mp4assets/wood.jpg` drew as a video texture. Android now looks for `.mp4`, as iOS does.
- **Phones: a tap goes to the node under the finger while the screen centre moves off a hovered node (`viro_renderer-release.aar`, `ViroKit`, virocore `VROInputControllerAR`).** Hover follows the centre of the screen, and the click grace meant for hand-held controller rays sent a tap made just as the centre left a node with `onHover` to that node instead. Screen-touch scenes no longer use the grace; Quest and Cardboard controllers keep it.
- **Text: rows of glyphs no longer draw over each other (`viro_renderer-release.aar`, `ViroKit`, virocore `VROGlyphAtlasOpenGL`).** When a row's first glyph was its tallest, the next row of the font atlas started inside it.
- **iOS: `mat4` shader uniforms are set (`libViroReact.a`).** A `mat4` in `materialUniforms` or `ViroMaterials.updateShaderUniform` did nothing on iOS; it now takes the 16 numbers in the order Android does.
- **iOS: `ViroMaterials.updateShaderUniform` with a `sampler2D` reaches nodes using the material (`libViroReact.a`).** A node draws its own copy of a material, and the update copied number uniforms to those copies but not textures.
- **Clearing `materials` on a loaded `Viro3DObject` gives a GLB's meshes their own materials back (`react_viro-release.aar`, `libViroReact.a`).** The merge onto the model's meshes stayed after the prop was cleared. On iOS, changing `materials` after the model loaded (`['a']` to `['b']`) also never reached the meshes; it now does. On both platforms the `shaderOverrides` are applied again on top when `materials` changes or is cleared.

## v3.4.0 — 3 December 2026

Built on virocore 3.4.0, which ships in this package. The web build works with `@reactvision/viro-web-renderer` 1.4.0 or later (the peer range stays `^1.4.0`); 1.4.1 reports a frame that throws as an abort.

### Added

- **`onARSessionError` on `ViroARSceneNavigator`.** The AR session says why it could not start: on Android each ARCore startup failure (not supported, not installed, install declined, needs an update, transient), on iOS `AR_NOT_SUPPORTED` and a camera permission that was denied or restricted. `ViroARSessionError` and `ViroARSessionErrorCode` are exported.
- **`arSceneNavigator.getDepthMap()`** returns the current frame's depth map on the CPU: `{ source, width, height, depth, confidence, intrinsics, cameraToWorld }`, with `depth` in metres as a `Float32Array`, confidence from 0 to 1, intrinsics scaled to the depth image and the pose of the frame it belongs to. LiDAR or the monocular estimator on iOS, the Depth API on Android. `ViroDepthMap` is exported.
- **Android: `shaderModifiers` and `materialUniforms` as node props, as on iOS.** Same shapes as in `ViroMaterials.createMaterials`, plus the `{ name: number | vector }` shorthand. They apply over copies of the node's materials, so changing the prop replaces what it set instead of stacking, and on a model they reach every child mesh.
- **Android: `canDrag`, `canPinch` and `canRotate` on the scene root, as on iOS,** with `dragType`, `dragPlane` and their events. Portal scenes keep the node events they had.
- **`ViroObjectDetector` takes an `https://` `model`.** It is downloaded once into the app's cache, one file per URL, on both platforms; `onError` reports a failed download.
- **`ViroPhysicsReplicator`: physics bodies shared across devices** over a `ViroReplicationClient`. The device that holds the claim simulates and sends samples with velocity at each tick; the others place the body and extrapolate between ticks, up to a cap. A change of authority is reported so the app can switch body types.
- **`startScanCapture(dir, { mode, depth, maxDurationS })` and `stopScanCapture()` on `ViroARSceneNavigator`:** a session recording made for ViroScan, in room or object mode, that stops by itself after `maxDurationS`. The result gives the directory to upload and the `measure` value ViroScan reads.
- **Quest: `startRecording` and `stopRecording` on the Quest navigator** in mixed-reality scenes, from the passthrough camera, with the same results as the AR navigator. No depth. Quest 3 and 3S, Horizon OS v74 or later, with the camera permissions.
- **Quest: `ViroARImageMarker` and Studio's image-triggered assets work on the headset,** found in the passthrough camera's frames; the headset hint says to look at the image.
- **Quest: Studio's free-tier watermark shows in the headset view,** head-locked.
- **Web: warnings for scenes that cannot work as written,** each logged once with the `[Viro web]` prefix:
  - a `ViroARPlaneSelector` that has received none of the planes the scene reported within 3 s, because the scene's `onAnchorFound`, `onAnchorUpdated` and `onAnchorRemoved` are not forwarded to it through a ref;
  - a `position`, `rotation`, `scale`, `rotationPivot` or `scalePivot` that is not an array of 3 finite numbers;
  - a `physicsBody` `type` other than Static, Dynamic or Kinematic, which is treated as Static;
  - a `ViroText` drawn smaller than 3 cm by 3 cm (`width` and `height` times `scale`), which looks like a dot;
  - a Dynamic body that has fallen more than 5 m below the top of the lowest Static body, or below -20 m when there is none, with its `viroTag` and where it started.
- **Android: `ViroInput` trace of controller clicks through the bridge.** `adb shell setprop log.tag.ViroInput VERBOSE` logs each click as it reaches a component's event delegate and as it is handed to React Native, and each `ViroController`'s delegate being set, enabled and torn down. Off by default.
- **Quest: `onHandUpdate` on `ViroXRSceneNavigator` is called.** It is passed through `ViroQuestEntryPoint` to `ViroVRSceneNavigator`, and the renderer now reports the joints the hand input already locates each frame. The handler gets `{ left, right }` as `ViroHandUpdateEvent` declares it: each of the 25 joints from the wrist to the little fingertip by name, with its `position` in metres in scene coordinates and its `radius`, or null for a hand that is not tracked. It is called up to 30 times a second while either hand is tracked, and once when neither is any longer. Nothing is computed or sent while the prop is unset.
  - The bridge sends each hand as one array of 100 numbers, not a map per joint, and `ViroVRSceneNavigator` names the joints. The renderer only copies the joints on its own thread; the arrays are built on the UI thread, and an update the UI thread has not taken yet is replaced by the newest rather than queued, so a busy JavaScript thread gets fewer updates, never late ones.
  - Needs virocore with `ViroViewOpenXR.setHandUpdateListener`.
- **`ViroGameLoopUtils.playAnimation` and `stopAnimation`: play, switch or stop a node's animation without a React render.** They sit beside `setPosition`, `setRotation` and `setScale` and work the same way: a view-manager command on the shared node manager, so no `setState`, no render and no Fabric commit. `playAnimation(nodeRef, name, { loop, delay, duration, ifRunning })` resolves `name` as the `animation` prop does (a clip in a `Viro3DObject`'s own model first, then a name registered with `ViroAnimations`) and replaces whatever the node is playing; `ifRunning: "keep"` leaves a clip that is already playing alone, where the default `"restart"` plays it from the start. `stopAnimation(nodeRef, { mode })` pauses and keeps the pose, or with `"reset"` ends the clip so the next play starts it over. Android, iOS and visionOS.
  - The `animation` prop is still the right tool for an animation that is set once. A command is for a clip that changes many times a second, where each prop change costs a render.
  - A command is not written back to React. It holds while the node's `animation` prop keeps its value, however often the component renders, and the next change to that value wins. The prop's `onStart` and `onFinish` are not called for a clip a command played; there is no finish event for a command yet, so time a one-shot clip yourself.
  - An unknown name is a warning in the native log and changes nothing, and a call for a node that is not mounted is dropped. A model's own clips are known once it has loaded.
  - `"reset"` ends the clip and returns the node to its rest pose (virocore `VRONode::resetToRestPose`). A `Viro3DObject`'s model goes back to the pose it loaded in: each node of the model to its own position, rotation and scale, morph targets to their weights, and a skinned model's skeleton to its bind pose (an FBX model to the pose it loads in). Weights set with `morphTargets` stay. The node itself goes back to the transform it had before the first `playAnimation` that moved it, which only a `ViroAnimations` clip does: with a model's own clips its position, rotation and scale stay where the app put them, so a character moved with `setPosition` stays where it walked to. Child components under the node are not reset. The reset is applied where the clip ran (the rendering thread; on visionOS its render thread), after the clip is ended, so the clip's next frame cannot undo it. A paused clip is not affected.
- **`PlayAnimationOptions` and `StopAnimationOptions` types.**
- **Web: `ViroGameLoopUtils.playAnimation` and `stopAnimation`.** On the web they warned once and did nothing. They now go to the node's ref, which gains `playAnimation(name, options)` and `stopAnimation(options)` beside `setNativeProps`, and drive the web renderer as the `animation` prop does, with no render. They behave as on native: a model's own clip first, then a name registered with `ViroAnimations`; an unknown name is a console warning, once per name, and changes nothing; a different clip replaces the running one from where it is; `ifRunning: "keep"` leaves a running clip alone and resumes a paused one; `"pause"` keeps the pose and `"reset"` ends the clip; and a command holds until the `animation` prop's value changes, with the prop's `onStart` and `onFinish` not called while it does. A relative animation (`"+=1"`) played after a stop starts from where the node was stopped.
  - `duration` applies to a `ViroAnimations` animation, setting each of its members' durations as native does. The web renderer plays a model's own clip at its own length, so there it is ignored with a warning.
- **Android: `ViroSpatialSound.playOneShot(name, position, options)` and `ViroSound.playOneShot(name, options)`.** They play a clip preloaded with `ViroSound.preloadSounds` once, at a world position or head-locked, with no component mounted for it. A `ViroSpatialSound` or `ViroSound` per cue created a native sound, copied the clip out of the app and prepared a player each time, on the main thread, which is what made a game with many cues lag on Quest. A one-shot decodes its clip into the audio engine the first time and plays from memory after that; up to 8 plays of one clip sound at once, and one more ends the oldest. Nothing runs on the main thread. `options` takes `volume`, and for a positioned clip `rolloffModel` (`"none"`, `"linear"`, `"logarithmic"`), `minDistance` and `maxDistance`. Both resolve `true` when the clip was handed to the audio engine and `false` when it was not (not preloaded, or no scene mounted), and never reject. On visionOS and the web they resolve `false`: there is no one-shot path there yet. `ViroSoundOneShotOptions` and `ViroSpatialSoundOneShotOptions` are exported.
- **iOS: `ViroSpatialSound.playOneShot` and `ViroSound.playOneShot` play, as on Android.** They resolved `false` with a warning there. `VRTSoundModule.playOneShot` takes the same name, position and options and plays through the renderer of the scene given one most recently, on the GVR audio engine `ViroSpatialSound` already uses: the clip is decoded once and played from memory, up to 8 plays of one clip sound at once, and the module only hands the clip over on the main thread, while the renderer decodes and plays it on a background thread. A positioned clip is spatial with its rolloff; with no position it plays head-locked. It resolves `false`, with the reason in the log, when the name was not preloaded, no scene is mounted or the clip has not finished loading, and never rejects. visionOS has no sound module, so there it still resolves `false` with one warning. Needs virocore with `VRODriverOpenGLiOS::playSoundOneShot`.
- **Scans in low light: `startRecording` options and `getCaptureConditions()` on `ViroARSceneNavigator`.**
  - `maxExposure` caps the sensor's exposure while recording (seconds, iOS 16 and later), so turning the phone in a dark room smears the photos less.
  - `torch` turns the torch on for the recording.
  - `codec: "hevc"` and `bitrate` set the video encoding; HEVC keeps more of noisy low-light detail at the same bitrate.
  - `stills` (iOS 16 and later) also takes high-resolution stills while the camera moves, which ViroScan prefers to video frames.
  - `getCaptureConditions()` answers, at any time, the exposure, ISO, light estimate, tracking, turning speed, the motion blur that gives at a 1440 px photo, and whether the scene is dark, so a scan screen can tell the user to add light or move slower. See `ViroCaptureConditions`.
  - Every recording now writes the exposure, light and tracking state of each frame into session.jsonl, which ViroScan uses to drop blurred frames and to recognise a dark scan.

### Changed

- **Android: `getControllerRayAsync` and `getControllerForwardAsync` reject instead of crashing or hanging.** `E_CONTROLLER_NOT_READY` when the `ViroController` is not attached to the renderer yet, is torn down, or the tag is not a mounted `ViroController` (`getControllerRayAsync` resolved `null` for the last of these, and `getControllerForwardAsync` never settled); `E_CONTROLLER_TIMEOUT` when the renderer does not answer within 2 seconds. A source with no ray of its own still resolves `null`.
- **Android: an `animation` prop set again with the same values is left alone.** Only a change to `name`, `run`, `loop`, `delay`, `duration` or `interruptible` reaches the animation. Under Fabric a parent re-render with a new but equal object applied the prop again: a running animation logged `Unable to play animation in state RUNNING` each time, twice on a `Viro3DObject`, and an `interruptible` one restarted. That message is now verbose. An app no longer needs to build each `animation` object once.
- **Quest: `exitVRScene()` says what it did.** It returns a promise that resolves, and never rejects, with `{ finished, panel }`: how many VRActivities were finished, and how the panel was brought forward (`"home"`, `"started"`, `"failed"`, or `"none"` when no VRActivity was found). It can still be called and forgotten. `exitVRScene({ panel: "direct" })` starts the panel activity itself and skips Horizon Home: the app's React activity that was last in front (a library's own activity, such as a payment sheet, does not count), or else its launch activity. Home stays the default, because it is what puts the panel back where the wearer left it; whichever route is asked for, the other is tried if it cannot be started. `ViroExitVRResult` and `ViroExitVROptions` are exported.

### Fixed

- **Types: an `onCollision` handler that takes `(viroTag, collidedPoint, collidedNormal)` type-checks on the components built on `ViroBase` (`ViroBox`, `ViroNode`, `ViroSphere`, `ViroAnimatedImage` and the rest), `ViroButton` and `ViroController`.** `ViroObjectProps` declared it as `() => void`, and the intersection with `ViroCommonProps` rejected any handler with arguments.
- **Types: `bloomThreshold` on a `ViroParticleEmitter` `image` is optional,** as iOS, Android and the web already treated it.
- **Types: a Compound `physicsBody.shape` needs no `params`.** It is built from `children`, or inferred from the node's children when it has none; Box and Sphere still take `params`.
- **Docs: `physicsBody.velocity` is a constant velocity,** reasserted every physics step, so gravity and collisions cannot change it. A launch or a throw uses `setVelocity` or `applyImpulse` on the node's ref. A Box shape's `params` and a Box in `findCollisionsWithShapeAsync` are the full width, height and length, not half of them.
- **Android: no crash when a ray is asked for before the controller is attached.** `getControllerRayAsync` and `getControllerForwardAsync` on a `ViroController` whose scene had not reached the renderer threw a `NullPointerException` on the main thread, about 0.4 s after VRActivity started on Quest, on some launches. They reject with `E_CONTROLLER_NOT_READY`.
- **Android: every ray request settles.** The renderer holds the callback of a request through a weak reference, and nothing else held it, so a garbage collection before the answer dropped it and the promise never settled. The bridge holds each request until it is answered or times out.
- **Android: a `ViroController` gets controller events back when a newer one is torn down.** The renderer delivers them to the delegate set last, so after a scene pushed on top of another was popped, the first scene's `ViroController` received nothing. Mounting a second one under the same navigator now logs a warning. Props applied to a torn-down `ViroController` no longer throw.
- **Quest: a finishing VRActivity no longer answers the next headset view.** Its React surface stays mounted until the activity is destroyed, and its `ViroQuestEntryPoint` stayed subscribed, so entering again in that window mounted a second navigator in the dying activity, which also took the `push` / `pop` calls meant for the new one. `VRLauncher` now reports a VRActivity that starts finishing (`ViroVRActivityFinishing`), `exitVRScene()` does the same at once, and every mounted entry point stops listening.
- **Android: `ViroSound.preloadSounds` loads bundled sounds in a release build.** There a `require()`d sound is a resource name with no scheme, which was handed to the renderer as it came and downloaded as a URL: `IO error downloading file at URL [assets_audio_…]`, and `{ result: false, msg: "Failed to load sound" }` for every entry. The name is now resolved to the app's resource, as `ViroSound`'s own `source` is.
- **Quest: `launchVRScene` waits for a finishing VRActivity to be destroyed** before starting the next one, for up to 4 seconds, instead of starting a second VRActivity beside it. A live VRActivity is reused, as before (it is `singleTask`).
- **Quest: `exitVRScene()` no longer does nothing in silence when it cannot find the VRActivity.** It found VRActivities by reflecting into `ActivityThread.mActivities`, a hidden API, and returned without a word when that came back empty: the wearer stayed in the headset view and nothing was logged. VRActivities are now tracked through the application's activity lifecycle callbacks, with the React context's current activity and then the old lookup as fallbacks, and an exit that finds none logs a warning and resolves `finished: 0`. Screen capture and the permission prompt on Quest find the VRActivity the same way.
- **Web: `ViroGameLoopUtils.setPosition`, `setRotation` and `setScale` no longer throw.** They called `findNodeHandle`, which react-native-web does not implement, so every call threw, `useViroMapCamera` included. On the web they now write through the node's `setNativeProps`.
- **iOS: a `ViroGameLoopUtils` command for a node that has just unmounted is dropped,** where it logged an error (a redbox in a debug build).

## v3.3.0 — 26 November 2026

Needs `@reactvision/viro-web-renderer` 1.4.0 for the web build (the peer range is now `^1.4.0`). Each web change that needs new renderer API checks for it, and on 1.3.0 keeps the old behaviour with a one-time warning. iOS behaves as in 3.2.3.

### Added

- **Web: `onARPointCloudUpdate` and `displayPointCloud` on ViroARScene.** The tracker's feature points arrive each frame in native's shape (`points` as `[x, y, z, confidence]`, `identifiers`), in metres once the tracker's scale resolves; `displayPointCloud` draws them as particles, with `imageSource`, `imageScale` and `maxPoints`.
- **Web: AR hit tests return `FeaturePoint` results** with either point cloud prop set, and Studio's web player falls back to one when a tap misses every plane, as the native host does.
- **Web: `virtualCamera` on `ViroSceneNavigator` and `Viro3DSceneNavigator`.** Opt-in: the mouse, two fingers or the keys move the point of view (walk, look around in place, orbit a centre, `lookFrom`, `pose`), through a camera node of its own that stands aside while the scene makes one of its own `ViroCamera`s active. In an AR scene without a camera it stands in for the device, with hit tests against its own planes.
- **Web: `fieldOfView` on `ViroCamera`,** across the viewport's longer side, as on native.
- **Web: `emissionColor`, `emissionTexture` and `reflectiveTexture` on materials.** The emission texture loads linear, as on iOS and Android, and scales `emissionColor`; the reflective texture is a cube map. They need renderer 1.4.0; on 1.3.0 they warn once.
- **Web: `onWebRendererError` on the three web navigators,** called when the renderer cannot start (a `ViroWebGLUnavailableError` from a renderer newer than 1.3.0, most often no WebGL2). `StudioSceneNavigator` on the web reports it through `onError` and `renderError`, as it does a failed scene load.

### Changed

- **Web: under a scene `ViroCamera` in AR, dragging works** and the ray and position hit tests start from the drawn camera: the camera node's position with the device's rotation, as virocore draws it.
- **Web: a scene's own `timeToFuse` applies,** and every gesture is switched off when the scene unmounts.
- **Web: a GLB loads as a GLB** whatever `type` it is given; the file's header decides.
- **Web: a tracked frame with a reason reports `TRACKING_LIMITED`,** as ARKit does: excessive motion, too few features or too little light reach `onTrackingUpdated` while content keeps drawing.

### Fixed

- **Web: `ViroAnimatedImage` plays GIFs where `ImageDecoder` is missing or reads fewer frames than the file has,** with a decoder of its own (interlacing, disposal and transparency included).
- **Web: `ViroSpinner`'s built-in images load in any bundler.**
- **Web: dragging a node under a turned or scaled parent** moves it along the parent's axes, from the first frame.
- **Web: a renderer that cannot start says so on the canvas.** The 3D and VR navigators used to leave a blank canvas and log to the console. Each now shows a message over it ("This browser cannot show 3D content: WebGL2 is unavailable.", or a generic one on renderer 1.3.0 and older). The AR navigator shows the same message in place of its camera prompt and Start AR button, which could never succeed.
- **Web: surfaces are in metres from the first one,** and keep their anchor ids through a tracking loss, so a `ViroARPlane` and content on it stay put (tinyvio, through the renderer).
- **Android: `emissionColor`, `emissionTexture` and `reflectiveTexture` on a material work, as on iOS (`react_viro-release.aar`, virocore `Material`).** As on iOS and the web, an `emissionTexture` scales `emissionColor`, which is black by default, so it needs an `emissionColor` to show. The first two threw "Invalid color/texture property" when the materials were created, and the reflective cube map was loaded and then dropped. `ViroMaterial` now types `emissionColor` and `emissionTexture`.
- **Android: a material with a `reflectiveTexture` no longer crashes the app.** Each face of the cube map was looked up in the whole cube map instead of in its own source, which threw `Unable to find "uri" key`.

## v3.2.3 — 21 November 2026

Needs `@reactvision/viro-web-renderer` 1.3.0 for the web build (the peer range is now `^1.3.0`). Each web change that needs new renderer API checks for it, and on 1.2.0 keeps the old behaviour with a one-time warning. iOS and Android behave as in 3.2.2, apart from the R8 fix below.

### Added

- **Web: most of the web-vs-native parity review (2026-11-18).**
  - Navigators: `project` and `unproject` on all three web navigators, `sceneNavigator` / `arSceneNavigator` on their refs, `recenterTracking` on the 3D navigator; `ViroVRSceneNavigator` renders in mono; `takeScreenshot`, `startVideoRecording` and `stopVideoRecording` on all three, used by Studio's TAKE_PHOTO and RECORD_VIDEO.
  - Scenes and nodes: scene-level `onClick`, `onClickState`, `onHover`, `onPinch`, `onRotate` and `onFuse`; `onTransformUpdate`; `ignoreEventHandling`, `rotationPivot`, `scalePivot` and `highAccuracyEvents`; `postProcessEffects` on ViroScene and ViroARScene; `ViroController` reports scene-wide clicks, pinches, rotates, fuses and drags.
  - Animation: `registerAnimations` keeps chains, sequences, parallels and aliases; `onFinish` fires at the end of every pass; `run={false}` pauses and `run={true}` resumes; `color` and `material` animate.
  - Materials and geometry: `Viro3DObject` `materials` reach the model; a `materials` array applies per face or submesh; `ViroGeometry` keeps its submeshes; `arShadowReceiver` on ViroQuad and ViroPolygon; primitives rebuild on size changes; `ViroQuad` `uvCoordinates`, `ViroSphere` segments and `facesOutward`, `ViroPolygon` holes and UVs.
  - Media: `ViroAnimatedImage` animates through `ImageDecoder`; `stereoMode` on images and videos; `placeholderSource`; `ViroSkyBox` `color`; `Viro360Image` `isHdr`; `seekToTime`, `onBufferStart`, `onBufferEnd` and `onUpdateTime` on video and sound; `ViroSound.preloadSounds` / `unloadSounds`; `StreamingAudioManager` plays pushed PCM through Web Audio; `ViroImage.evictFromCache`.
  - Portals: each portal gets its own background, and `onPortalEnter` / `onPortalExit` fire.
  - Physics, particles and lights: hidden bodies leave the simulation; empty Compound shapes build from the children; `applyImpulse` with an offset adds torque; `velocity` is constant; held force and torque; `findCollisionsWithRayAsync` and `findCollisionsWithShapeAsync`; `drawBounds`; particle emitters take every native prop and update while running; `shadowOrthographicPosition`.
  - AR: plane detection is on by default, as on native; tracking reasons, `onTrackingInitialized` and `onPlatformUpdate`; `anchorDetectionTypes`; plane classification and vertices when the feed has them; `ViroARPlane` `pauseUpdates`; `onCameraARHitTest`; hit tests on a virtual camera's planes; Studio's MANUAL plane detection mounts the plane selector.
  - Permissions: `checkPermissions` and `requestRequiredPermissions` answer camera, microphone and location. They resolved `{}`, so an app gating AR on `result.camera` never opened it.

### Fixed

- **Android: a release build with R8 minification no longer crashes at launch.** Viro uses WorkManager for VPS scan uploads, and WorkManager 2.9.1 brings Room 2.5.0, whose keep rule leaves out the constructor Room calls by reflection to create WorkManager's database. R8 removed it, so the app crashed on start in `androidx.startup.InitializationProvider` with `Failed to create an instance of class androidx.work.impl.WorkDatabase`. Viro's consumer rules now keep that constructor, as Room 2.6 does. Expo SDK 58 turns minification on in its Android template, so an app on it with nothing else bringing Room 2.6 or later hit this on its first release build.
- **Web: a .gltf with external `.bin` or image files no longer aborts the page.** They are fetched beside the model or from `resources` and inlined; a missing file fails that model through `onError`.
- **Web: calls that threw now work:** `project` / `unproject` on the 3D and AR navigators, `seekToTime`, `ViroImage.evictFromCache`, and `ViroController`, which crashed the Viro Live page.
- **Web: the Studio navigator wraps scenes in the native error boundary with retry,** so a scene that throws no longer replaces the whole page.
- **Web: `ViroOrbitCamera` looks at its focal point** (its yaw and pitch signs were flipped), releasing a `ViroCamera` returns to the default camera, and camera reads and drag work under a camera component.
- **Web: spatial sound uses native's rolloff defaults,** the listener follows the camera outside AR, and `position` is in the parent's space.
- **Web: asking for the microphone after a `ViroSound` works on Safari;** it failed with `InvalidStateError` and no prompt.
- **Web: a tap on empty space reports position `[]`,** as native does.
- **Web: the Viro Live harness** exports the constants, hooks, helpers and every component with a web file, and a stub called outside render warns instead of throwing.

## v3.2.2 — 18 November 2026

### Added

- **Web: the web runtime matches native in many more places (`*.web.tsx`, Studio's web host).** Needs `@reactvision/viro-web-renderer` 1.2.0, now the peer range.
  - **Gestures:** `onPinch`, `onRotate` and `onFuse`; drag in live AR and the 3D navigators, following the node every frame in its parent's space, with `FixedToPlane` in the Studio host. A press that a second finger cancels ends its drag.
  - **Node refs:** `getTransformAsync`, `getBoundingBoxAsync`, `getMorphTargets`, and `setNativeProps` for transform, opacity and visibility.
  - **Text:** `ViroText` takes `fontWeight`, `fontStyle`, `extrusionDepth` and `outerStroke`.
  - **Materials:** alpha, bloom threshold, colour write mask and chroma key; alpha under 1 turns depth writing off unless the material sets it, as on native.
  - **AR:** an ambient light estimate from the camera feed (`onAmbientLightUpdate`), which also scales Studio's light rig; `onCameraTransformUpdate`, `getCameraOrientationAsync` and `getCameraPositionAsync`; hit tests return `ViroARHitTestResult`, with `performARHitTestWithRay`, `performARHitTestWithWorldPoints` and `performARHitTestWithPosition`; `resetARSession(true, …)` restarts tracking.
  - **Navigation:** `Viro3DSceneNavigator` supports `push`, `pop`, `popN`, `jump` and `replace`, and AR scenes get the navigator as `arSceneNavigator` too.
  - **Animation:** a declarative animation's `onStart` and `onFinish` fire, a relative animation starts from where the node is, and model clips honour `delay`.
  - **Capabilities:** `webCapabilities` lists what the web host drops; cloud anchors report themselves unsupported, and `isARSupportedOnDevice` answers from what the browser offers.
  - **Studio web host:** animations follow the native host's rules, `ALERT` functions show in a dialog over the canvas, `onSceneChange` fires once a navigation has loaded, a `NONE` scene's assets wait for tracking, and tap-to-place waits for the AR session.

### Fixed

- **Android: a minified GVR / VR build keeps the classes `libgvr.so` looks up by name.** GVR's own rules keep only the classes marked `@UsedByNative`, while its native library also finds `VrParamsProviderJni`, `GvrApi$PoseTracker`, `ExternalSurfaceManager` and others by name, which R8 could remove. Viro's consumer rules now keep `com.google.vr.**`. Expo SDK 58 turns R8 on for release builds by default, so a VR app upgrading to it would minify GVR without opting in. AR-only apps were not affected.
- **Web: sounds mix with video on iOS.** They play from decoded buffers on one AudioContext; on iOS WebKit a sound beside a video with sound went quiet. Media the browser holds back plays at the first gesture, and the page asks for a playback audio session.
- **Web: a lost WebGL context recovers.** When it comes back, the navigators create a new renderer and mount the scene again; live AR shows its Start button again.

### Changed

- **The `@reactvision/viro-web-renderer` peer range is `^1.2.0`.** The web components compile against its new API; on an older renderer at runtime, styled text, material effects, two-finger gestures and node reads fall back with a warning.

## v3.2.1 — 17 November 2026

### Fixed

- **Android: hosting a cloud anchor with the `reactvision` provider no longer fails on a slow uplink (Spatial 1.5.0, virocore 3.2.1).** The upload of the anchor's descriptors timed out after 30 s even while it was still sending, so `hostCloudAnchor` failed with `timeout` on a slow connection and the work done on the device was lost. The timeout now grows with the upload, up to 140 s, and a failed upload is sent once more.
- **Cloud anchor resolve reports are accurate (Spatial 1.5.0).** The report sent to the platform after a resolve carries the attempt's real match and inlier counts and why it failed or was cancelled, and hosting tells the platform the device and the descriptor format, so the dashboard's numbers are right.
- **Android: a release build with R8 minification no longer fails on missing classes.** The GVR SDK Viro bundles references protobuf and VR logging classes it does not ship, and R8 stopped the build on them (`Missing classes detected while running R8`). Viro's consumer rules now tell R8 to ignore them. Expo SDK 58 turns minification on in its Android template (`android.enableMinifyInReleaseBuilds`), so an app on that template hit this on its first release build. Nothing changes at runtime: the classes are missing with or without R8.
- **Android: a node placed at the root of an AR scene no longer floats free when ARCore is slow to start tracking.** Viro anchors each direct child of `ViroARScene` to an ARCore anchor so it stays put as ARCore refines its map, retrying once a second up to three times. ARCore cannot make an anchor before it tracks, so when tracking took more than about three seconds to start (a dim room, a covered camera, fast motion), all three tries failed and the node stayed unanchored for the session, drifting or jumping as tracking settled. Viro now waits for the scene's tracking to be NORMAL before it tries, so the node anchors once tracking starts. A position set on the node during that wait is now the one it anchors at; before, a retry put the node back at the position it was mounted with.
- **Android: content can follow a cloud anchor resolved with the `reactvision` provider.** `resolveCloudAnchor()` returned a fixed position that nothing updated, so after ARCore shifted its world (typically after the app came back from the background and ARCore relocalised) content placed there drifted away from the real spot. The resolved anchor is now an ARCore anchor (virocore): `onAnchorUpdated` on `ViroARScene` reports it under the result's `anchor.anchorId`, and children of `<ViroARPlane anchorId={anchor.anchorId}>` move with it. Content placed from `anchor.position` alone still does not move. iOS is unchanged. The resolve result's `anchor.anchorId` is now the ARCore anchor's id; its `cloudAnchorId` is unchanged.
- **Android: an AR scene method called while its screen is hidden no longer crashes.** A tab switch or a screen pushed on top tears the AR scene down without unmounting it, and a call still queued, such as a `getCameraGeospatialPose` poll, reached the torn-down scene and crashed with SIGSEGV. The navigator now skips a torn-down scene, so the call answers `AR scene not available`, and virocore's `ARScene` answers instead of crashing when it is called after dispose.
- **iOS: content placed at the root of an AR scene now stays put as ARKit refines its map.** Android has always anchored each direct child of `ViroARScene` to a native anchor; iOS anchored nothing, so placed content (a tapped pin, a scene's objects) kept its raw world position and shifted against the room when ARKit corrected its tracking. Each direct child is now anchored with an ARKit anchor once tracking is NORMAL, retried up to three times. The child keeps its own position: it sits under a node that applies only the change in the anchor's pose, so `position`, animations, drag and physics work in scene coordinates as before. Anchors, markers, planes and `ViroVPSAnchor` are left alone. Needs virocore with `VROARSessioniOS::createAnchoredNode`. A child not yet attached to the scene when it mounts waits for it instead of staying unanchored.

- **Android: tracking no longer flickers on phones that could not sustain Viro's camera config (virocore 3.2.1, #568).** On some mid-range phones (a Galaxy A56) `onTrackingUpdated` alternated between UNAVAILABLE and NORMAL about ten times a second and no plane lasted, while plain ARCore apps tracked on the same phone. The camera config is now capped at 1920×1080 at 30 fps (Viro took the largest CPU image the phone offered), a paused plane is kept instead of removed, and UNAVAILABLE reaches `onTrackingUpdated` after about 200 ms; NORMAL is still reported at once.
- **A tap on a moving node fires `onClick` (virocore 3.2.1).** A touch was hit-tested again at release, so a tap on a node that moved during the press (an animation, physics, the camera) sent `onClickState` down and up but no `onClick`. A short tap that barely moved now completes the click on the pressed node. Android touches were affected; on iOS only the long-press path was.
- **A node faded by its parent's `opacity` no longer hides translucent content behind it (virocore 3.2.1).** Children of a node with `opacity` below 1 were drawn as opaque and wrote depth, so text or other faded objects behind them disappeared.
- **iOS: `ViroARObjectMarker` fires when its object is detected (virocore 3.2.1).** Object anchors were dropped on every current iOS version, so an object marker never fired. An object target whose `.arobject` fails to load is now skipped with a warning instead of crashing the app.

### Changed

- **`ViroARScene.createAnchoredNode` documents what it returns.** It creates a native anchor at a hit result and returns its id and starting transform. Nothing can be attached to that anchor yet; the doc no longer suggests it holds content. To keep placed content in place, render it as a direct child of `ViroARScene`.

## v3.2.0 — 15 November 2026

### Added

- **`virtualCamera` on `ViroARSceneNavigator` on web.** Renders an AR scene with no camera, session or permission prompt, from a camera the viewer moves: right or middle drag to look around, shift-drag to pan, the wheel or a pinch to zoom, two fingers to orbit. A primary click or a single finger still reaches the scene as a tap. A floor plane is reported to `ViroARPlane` at `floorY` (default -1), so plane content shows. For previewing an AR scene where there is nothing to track with, such as a desktop browser.
- **Scene navigation in `ViroARSceneNavigator` on web.** `push`, `replace`, `jump`, `pop` and `popN` work, with the native navigator's tag semantics (`push("tag")` re-shows a scene pushed under that tag, `jump` moves it to the top, the root is never popped). They used to warn and do nothing.
- **Physics on web.** A scene now switches the physics world on when it mounts, as native creates it on demand, so a `physicsBody` simulates; `physicsWorld.gravity` sets the gravity (default -9.81) and `drawBounds` warns. Before, bodies on web only moved inside Studio scenes.
- **`onCollision` on web**, delivered to each node with the other body's `viroTag`, the contact point and its normal, as on native.
- **`applyImpulse`, `applyTorqueImpulse` and `setVelocity` on a node's ref on web.** An impulse is applied at the centre of mass; an offset warns.
- **Dragging on web with `virtualCamera`.** `onDrag` enables it, with `dragType` `FixedDistance` (the default), `FixedDistanceOrigin`, `FixedToPlane` (with `dragPlane`) or `FixedToWorld` (the horizontal plane through the grabbed point, since there are no detected surfaces). A dynamic body is held kinematic while dragged and thrown with the pointer's velocity when let go. Dragging under a rotated or scaled parent is not exact yet, and live web AR has no drag (it warns).
- **`ViroController` takes the same handlers on every platform.** iOS now delivers `onDrag`, `onPinch` and `onRotate` (it exported pinch and rotate but never enabled them), and Android now enables `onDrag`, `onPinch` and `onRotate` too (`canDrag`, `canPinch` and `canRotate` were sent from JS and ignored). Payloads match the node handlers'. Pinch and rotate fire once virocore forwards them to the controller (virocore 3.2.0); drag already did. Each is delivered where the input produces it: pinch and rotate come from a touch screen, so a Quest controller does not send them. `onTouch`, `onScroll`, `onSwipe` and `onControllerStatus` remain Android and Quest only, because no iOS input produces them.

### Changed

- **Breaking: requires React Native 0.88 and Expo SDK 58.** `expo` is `>=58.0.0 <59.0.0` and `react-native` is `>=0.88.0 <0.89.0`, with React 19.3. React Native 0.86 and Expo SDK 57 are no longer supported. The iOS and Android binaries are rebuilt against 0.88. On Apple Vision Pro this means `@reactvision/react-native-visionos` 0.88.x, the optional peer dependency now ranges `>=0.88.0 <0.89.0`, and the `visionos/` folder comes from `@reactvision/visionos-template` 0.88.x; a 0.86 folder has to be regenerated.
- **Building the Android bridge from source needs Gradle 9.4.1 and AGP 9.2.1**, the versions React Native 0.88 brings. An app that consumes the published package is not affected.
- **`ViroNativeRef` is now `HostInstance | null`.** React Native 0.88 removed the `NativeMethods` type the ref carried; a host component's ref is a `HostInstance` with the same methods. `ViroCommonProps` leaves out `ViewProps.onClick`, which 0.88 types differently from Viro's.
- **An Android build without the `AR` xRMode leaves ARCore out (Expo plugin).** With `xRMode` set to `QUEST`, `GVR` or `OVR_MOBILE` only, the plugin no longer adds `:arcore_client` to `app/build.gradle` and `settings.gradle`, the `com.google.ar.core` meta-data or the `com.google.ar.core` `<queries>` entry, and a later prebuild without `AR` removes them. ARCore's own manifest entries go with the AAR. This is how the iOS plugin already treats its ARCore pods. A build that lists `AR` alongside other modes keeps ARCore. `:gvr_common` stays in every build, because the renderer links `libgvr` and audio on Quest runs on GVR audio. `isARSupportedOnDevice` returns `UNSUPPORTED` when ARCore is missing.
- **Clicks on web reach the node native would give them to.** A press on a child with no `onClick` goes to its nearest ancestor that has one, and a press on a clickable child drags its nearest ancestor with `onDrag`.
- **Changing a node's opacity or visibility on web no longer resets its position.** Position, rotation, scale, opacity and visibility are now applied separately, so a dragged or simulated node stays where it is.

### Fixed

- **A Studio scene's alert shows its own close button label (`StudioSceneNavigator`).** The button always read OK, whatever the scene's ALERT function set. It now reads `alert_action_button_title`, and OK when that is empty or the backend does not send it.
- **The Meta Quest alert panel's button fits its label.** It was a fixed pill sized for OK. It widens with the label and wraps a long one onto more lines, leaving room for the page counter, and Next on the earlier pages of a long message takes the same button.
- **`ViroObjectDetector` boxes and hit-test positions on iOS line up in a resized window.** They are computed from the AR view's bounds instead of the screen's, so they match the camera feed in a resizable iPhone window and in iPad multitasking (Split View, Slide Over, Stage Manager).
- **iOS: `ViroSound.preloadSounds` and sounds played by name work (virocore 3.2.0).** Preloading never loaded anything and its promise never resolved, and a `source={{ name }}` sound stayed silent. The data is now loaded and kept under its key, the promise resolves with `{ result, msg }` as on Android, and a named sound plays from it, firing `onFinish`. A downloaded sound also opens now: its temporary file path was read as a URL with no scheme.
- **Meta Quest: a `ViroXRSceneNavigator` scene gets `arSceneNavigator` and the navigator's `viroAppProps`.** The scene runs under VRActivity, a separate React root, and received only `sceneNavigator` with empty `viroAppProps`, so a scene written once for phones and Quest (which reads `props.arSceneNavigator.viroAppProps`) threw and showed "Something went wrong loading this scene". The panel now publishes `viroAppProps` over the Quest bridge on every change, and the scene sees the navigator under both names, as on a phone and on visionOS.
- **visionOS: the patches the Expo plugin copies apply to Expo SDK 58.** `expo-linking`, `expo-modules-core` and `react-native-worklets` had moved under the SDK 57 patches, so `patch-package` failed on install; all five are regenerated against `expo-linking` 58.0.17, `expo-modules-core` 58.1.0, `react-native-reanimated` 4.7.1, `react-native-screens` 4.30.1 and `react-native-worklets` 0.13.0, with the same changes. The `expo-modules-core` patch now also covers `build/`, which Metro bundles on SDK 58 in place of `src/`; without it a visionOS app failed at startup on `globalThis.expo.EventEmitter` and showed an empty window. A sixth, for `react-native-gesture-handler` 3.3.0, keeps its button from asking `UIScreen` for a frame rate, which visionOS does not have and which failed the build.
- **iOS: `ViroSpatialSound` and `ViroSoundField` no longer crash on mount.** The base class's `createSoundWithPath` had been commented out since the first commit, so these two components called a method that did not exist.

## v3.1.1 — 9 November 2026

### Added

- **visionOS: glTF models draw their normal, metallic-roughness, occlusion and emissive maps (virocore 3.1.1).** They drew with their base color only, flat; DamagedHelmet came out as a white silhouette.
- **An occlusion map on its own UV set (`TEXCOORD_1`, a lightmap) samples that set (virocore 3.1.1).** Not on visionOS, where such a map is left out.

### Changed

- **A Meta Quest build no longer declares `WRITE_EXTERNAL_STORAGE` (Expo plugin).** The plugin removes it with `tools:node="remove"`, whichever library declares it, as it already does `NFC`. A Quest build's minSdk is 32, and from Android 11 the permission gives an app that targets API 30 or later no storage access. Meta's review asks for a reason for every permission an APK declares.

### Fixed

- **A Meta Quest build declares `com.oculus.permission.HAND_TRACKING` again, beside `horizonos.permission.HAND_TRACKING` (Expo plugin).** The Horizon Store refuses an upload that declares the `oculus.software.handtracking` feature without the old name: "The `<uses-permission android:name="com.oculus.permission.HAND_TRACKING" />` attribute is required to support the oculus.software.handtracking feature." 3.0.3 had replaced it with the new name. Horizon OS treats the two as one permission.
- **Metal surfaces look metallic without an environment map (virocore 3.1.1).** The flat ambient light lit them like matte paint; it now leaves out the share a metal reflects. A metallic model without a `lightingEnvironment` will look darker than in 3.1.0, as glTF and three.js have it.
- **A glTF `normalTexture.scale` and `occlusionTexture.strength` apply (virocore 3.1.1).**
- **Mirrored nodes (negative scale) in a GLB draw their faces (virocore 3.1.1).**
- **visionOS test scene:** the bridge's built-in test scene loads DamagedHelmet when it is in the app bundle, as it does shiba and Soldier.

## v3.1.0 — 8 November 2026

### Added

- **`hideContentWhenLost` in web AR options (`ViroARSceneNavigator` on web).** viro-web-renderer 1.1.0 hides the scene's content while tracking is lost; the option turns that off.
- **The world mesh types are exported from the package root.** `ViroWorldMeshConfig`, `ViroWorldMeshSource`, `ViroWorldMeshStats`, `ViroWorldMeshStatsResult` and `ViroWorldMeshUpdatedEvent`.
- **VPS server mode (`<ViroVPS localization="server">`).** Instead of downloading the location's map and matching the camera against it with SIFT on the device, `<ViroVPS>` sends a camera frame every `serverFixIntervalMs` (default 1000) to vps-server's `POST /vps/locations/{id}/localise`, which matches it with DISK + LightGlue and answers with the pose. The same fuser turns those answers into tracking, so `<ViroVPSAnchor>`, the world mesh and `onLocalized` work as before; once converged a frame goes every `serverRefreshIntervalMs` (default 10000), with the last pose as a hint. Each frame carries an `x-rv-device` id that stays the same for the session, so when a frame's connection drops while it waits in vps-server's line, the session's next frame takes its place there. No map is downloaded and nothing new runs on the device. It holds up where SIFT does not: on a car park recorded nine days apart, 77 % of frames localised against SIFT's 16 %, and at night 22 % against 0 %. It needs a connection, and the location's map must have been built with server mode on (vps-server's `VPS_SERVER_MAPS`); otherwise tracking ends with `NO_SERVER_MAP`. It needs a paid plan and is billed as Advanced VPS compute time, so a 401 or 403 (such as `PAID_PLAN_REQUIRED` or `COMPUTE_SPEND_LIMIT_REACHED`) ends tracking with its code; no answer, 429 and 5xx are retried with the next frame. Navigator methods `startVPSServerSession(load)` and `reportVPSServerFix(worldFromCamera, mapFromCamera, inliers)` back it, `captureVPSQueryFrame()` now returns the frame's sensor pose as `worldFromCamera`, and `getVPSLocalization()` reports `mode`. The native half is in virocore and the bridge sources, and needs `ViroKit`, `libViroReact.a`, `viro_renderer-release.aar` and `react_viro-release.aar` rebuilt.
- **`StudioSceneNavigator` takes `vpsLocalization` (`"device"` or `"server"`).** A Studio scene bound to a VPS location localised on the device only. The prop sets the mode for the navigator's scenes, and a change restarts the tracking of the scene on screen in the new mode, so an app can offer both to compare. Server mode needs a map built with it and is billed as above.
- **`getColocationDeviceId()`, and the replication socket sends it as `x-rv-device` (`ViroReplicationClient`, `VRTColocationModule`).** The co-location relay bills per device minute and counts a device once across its pose and replication sockets only when both name it. The native channel sends the process's id (ViroCore's `VROColocationSession::deviceId()`), and the replication client now sends the same one, read once through the native module. Without a native channel (web) it sends none.
- **A co-location join refused for the team's compute billing says so (`StudioColocationErrorCode`).** The relay's 403 `COMPUTE_SPEND_LIMIT_REACHED` maps to `COMPUTE_SPEND_LIMIT_REACHED`, and `COMPUTE_BILLING_NOT_SET_UP` and `COMPUTE_PAYMENT_FAILED` to `COMPUTE_BILLING_REFUSED`, where both read as `NOT_AUTHORIZED` before.
- **`ViroController.getControllerRayAsync(source)`.** Where the ray that carries a source last pointed, as `{ origin, forward }` in world space, or null when the source has no ray of its own, as with every iOS source. A click that hits nothing reports no position, so this is how to find where it was aimed. Needs the matching `viro_renderer-release.aar` on Android and `libViroReact.a` on iOS.
- **`onRoomMoved(listener)`, Meta Quest only.** Calls `listener` on the frame a recentre takes effect, and when the headset wakes, with how world coordinates moved against the room: a point fixed in the room was at p and is now at `move` × p, a column-major 4x4. The scene follows the wearer on a recentre, as Meta's store requires (VRC.Quest.Functional.9), and room planes stay on their surfaces by themselves; content an app placed in the room at world coordinates stays only if the app applies `move` to it. Returns the unsubscribe, and does nothing off Quest. Needs the matching `viro_renderer-release.aar` and `react_viro-release.aar`.
- **The Meta Quest menu highlights the item a controller or hand points at (`StudioQuestSceneHudOverlay`).** An item gave no sign that it was under the ray until it was clicked. The item each controller or hand points at now turns blue, and two rays on two items both show. Eye gaze, which cannot click, does not highlight. The Retry and Exit buttons of the failed-load panel do the same.
- **Every scene navigator sends a usage ping when it mounts.** Each mount of `ViroARSceneNavigator`, `Viro3DSceneNavigator`, `ViroVRSceneNavigator`, `ViroSceneNavigator`, and the web AR, 3D and scene navigators sends one request. `ViroXRSceneNavigator` sends one for itself and none for the navigator it renders, the Quest headset view included. The request carries a random install id, the app id, version and build, the platform, OS version and device model, the navigator and a few of its settings, the ViroReact and React Native versions, whether it is a development build, and whether `RVApiKey` is set. Native apps read these from the new `VRTUsageModule`; web pages use the hostname and the browser, and send nothing from `localhost` and other local hosts. It is sent with `fetch` after the navigator mounts, never retried, and a failure is ignored. `ViroTelemetry.setEnabled(false)`, exported from the package root, turns it off from JS on every platform, and so does `ViroTelemetryEnabled` = `false` in Info.plist or `com.reactvision.ViroTelemetryEnabled` = `false` in AndroidManifest. JS from this release on an older native binary sends nothing. See "Usage data" in the README.
- **Expo plugin option `telemetry`.** `telemetry: false` writes `ViroTelemetryEnabled` to Info.plist and `com.reactvision.ViroTelemetryEnabled` to AndroidManifest, and setting it back to `true` or removing it removes them.
- **The iOS privacy manifest ships with the pod.** `ios/PrivacyInfo.xcprivacy` was in the repository but in neither the npm package nor the podspec. It is now in both, as the `ViroReact_privacy` resource bundle, and declares the usage ping's Device ID, Product Interaction and Other Diagnostic Data as used for analytics, not linked to the user and not used for tracking.
- **`uploadScanRecording` takes `meshQuality` (`"low"`, `"medium"` or `"high"`).** It is sent as the scan's `mesh_quality`. `low` builds quickest and skips the HD mesh; `high` uses full-resolution depth, a denser HD mesh and twice the texture resolution, and takes about 1.75 times as long. Left out, the scan builds `medium`, as before. `ViroVPSMeshQuality` is exported.
- **VPS calls accept a user token (`ViroVPS`, `ViroVPSClient`, `ViroVPSScanUpload`).** Studio takes a user token on every VPS call, so an app with its own sign-in can act for its signed-in user without a secret key on the device and without `appUserId`: the locations and scans it makes are that user's, and it sees them and the project's shared ones. The app's backend mints the token with a secret key (`POST /functions/v1/app-user-tokens` with `project_id` and `app_user_id`, answering `token`, `expires_at` and `expires_in`, at most an hour away), and the app passes it as `accessToken` in `credentials`, or from a function returning credentials, which viro calls before each VPS request (once per `uploadScanRecording()`, below), so a token the function refreshes is picked up. `createUserTokenCredentials()` (next entry) makes that function. A client key in `credentials` still works, read-only and for the project's shared locations only, and cannot send `appUserId` (403 `APP_USER_ID_NOT_ALLOWED`).

  ```tsx
  import { ViroVPS, createUserTokenCredentials, uploadScanRecording } from "@reactvision/react-viro";

  // One per signed-in user, or call credentials.clear() at sign-out.
  const credentials = createUserTokenCredentials({
    projectId: PROJECT_ID,
    // Your backend's own route, which calls app-user-tokens with its secret key.
    fetchToken: async () => {
      const r = await fetch("https://api.example.com/rv-token", {
        headers: { Authorization: `Bearer ${await getSessionToken()}` },
      });
      return r.json(); // { token, expires_in, ... } as app-user-tokens answered
    },
  });

  <ViroVPS arSceneNavigator={props.arSceneNavigator} credentials={credentials} />

  await uploadScanRecording({ locationId }, outputDir, { credentials });
  ```

  `uploadScanRecording()` asks for the credentials once, when it starts, and the background transfer sends the same headers to Studio's complete call when the zip has landed. A token that expires during a long upload makes that call fail with 401 `APP_USER_TOKEN_EXPIRED`. The recording is stored by then, so the upload still answers the scan in `awaiting_upload`, and Studio queues it by itself: a sweep that runs every minute queues every admitted scan whose recording is stored at its declared size. Processing then starts up to a minute later, and nothing is lost. To avoid the wait, start an upload with a token that has the transfer's length left.
- **`createUserTokenCredentials({ projectId, fetchToken })` keeps a user token between VPS requests, and a refused user token is replaced once (`ViroUserTokenCredentials`, `ViroVPSClient`, `ViroVPSQuery`).** viro asks for credentials before every VPS request, a frame a second in server mode, and the mint gives each app user at most 60 tokens an hour, so a function that fetched a new token each time failed within the first minute. The function this makes calls `fetchToken` the first time, when less than two minutes (or a quarter of a shorter token's life) is left, and after a refusal. Requests that need a token at the same moment share one fetch, and while a refresh fails the token held is used until it expires. `fetchToken` returns the mint's answer as the backend passes it on, or the token alone. The lifetime comes from `expires_in`, else the token's `exp` minus `iat`, so a phone whose clock is wrong still refreshes on time. `clear()` forgets the token at sign-out, and a fetch that began before it is not kept. Separately, when Studio or the VPS server answers 401 `APP_USER_TOKEN_EXPIRED` or `INVALID_APP_USER_TOKEN`, viro calls the credentials function again with `{ refusedToken }`, and when it gives a different token, sends the request once more with that one, which the calls after it then use too (a scan upload's background complete call included). When the function throws or gives no other token, the request fails with the 401. So server mode keeps tracking past a token's expiry instead of ending with the 401. Credentials functions now receive that optional `ViroVPSCredentialsRequest`; one that ignores it works as before.
- **Co-location takes `credentials`, as `<ViroVPS credentials>` does (`joinColocation`, `useViroColocation`, `createColocationRoom`, `lookupColocationRoom`, `useViroColocationRoom`, `ViroReplicationClient`, `useViroReplicatedState`, `StudioSceneNavigator`, `VRTColocationModule`).** Pass the function `createUserTokenCredentials()` makes, and the pose channel, the replication socket and the room helpers send its user token as `Authorization: Bearer` with `x-project-id` and no `x-api-key`, where they sent the client key. The backend mints the token with the `colocation` scope. The pose channel gets the token for its join through the new native `setAccessToken`, and while the device is in the room viro hands it a renewed token two minutes (or a quarter of a shorter token's life) before the one it has expires, or at once when another call renewed it, since native code cannot ask JS for one and a reconnect sends whatever it holds; `leaveColocation()` stops that and clears the token, and the credentials' `clear()` stops it too. `useViroColocation` and `useViroReplicatedState` leave the room and join again when given a different `createUserTokenCredentials()` object or at its `clear()`, so a signed-out user's token does not stay in the room; the join reads the credentials again, so it fails when nobody is signed in by then. `useViroColocationRoom` sends a failed request again in the same two cases, and keeps a room it already found or created. `StudioSceneNavigator` takes them in its `colocation` prop, as `colocation={{ mode: "join", code, credentials }}` or `{ mode: "host", credentials }`, for its room create or lookup, relay checks, pose channel and shared state, sent for the scene's project, while its scene loads, cloud anchors and VPS keep the native credential. A running session fails with `NOT_AUTHORIZED` instead of joining again when its credentials become another `createUserTokenCredentials()` object, or stop or start being one, or at that object's `clear()`, and `retryColocation()` starts it again; any other new value, such as an inline function made every render, does not fail or restart it, and the next call or reconnect uses it. A join overtaken by a later join or a leave while it waits for the credentials resolves `{ success: false }` and makes no native call. A room helper call refused with 401 `APP_USER_TOKEN_EXPIRED` or `INVALID_APP_USER_TOKEN` gets a new token and is sent once more, and the 403 token codes are final. A replication handshake refused with 401 asks for a new token once, since a refused WebSocket shows JS the status but not the code. Credentials replace `apiKey` (and `headers` on the room helpers and the replication socket), carry the project, which `projectId` overrides when given, and may also hold an `apiKey`, which is then sent as before. Without `credentials` every call is unchanged: the client key, or the host's Studio session, and the types still require `apiKey` and `projectId` (on the replication socket, `projectId`). Cloud anchors, geospatial anchors, uploads and Studio scene loads keep the key. A browser keeps the key on the replication socket, since it cannot set handshake headers.

  ```tsx
  import { createUserTokenCredentials, useViroColocation, useViroColocationRoom } from "@reactvision/react-viro";

  const credentials = useMemo(
    () => createUserTokenCredentials({ projectId: PROJECT_ID, fetchToken }),
    [userId]
  );
  const room = useViroColocationRoom({ credentials, joinCode });
  const { peers } = useViroColocation({ roomId: room.roomId ?? "", credentials });
  ```

  The native half is `setAccessToken` in `VRTColocationModule` and ViroKit's `VROColocationSession`, so it needs `ViroKit`, `libViroReact.a`, `viro_renderer-release.aar` and `react_viro-release.aar` rebuilt; on an older native build a join with a user token fails with a message saying so, and a join without one is unaffected.

- **`sceneNavigator.resetWorldMesh()` clears the fused world mesh.** The mesh now persists across frames on the depth-image and monocular paths, which is the point, but a second scan in the same session would otherwise start inside the first one's room. Resolves `false` rather than throwing when the navigator is not mounted. On a LiDAR device ARKit owns the accumulation and this does nothing.
- **`worldMeshConfig` takes `accumulate`, `voxelSize` and `maxMemoryMB`.** They configure the renderer's fusion of depth frames: whether to fuse at all (default on), the fusion voxel edge in metres (default 0.04) and the budget for the fused volume (default 64 MB), past which the least recently seen blocks are dropped. `accumulate: false` reproduces the per-frame behaviour.
- **`getWorldMeshStats()` reports `source` and `accumulated`.** `source` is `"lidar"`, `"depth"`, `"monocular"`, `"plane"` or `"unknown"`, so an app can tell a scanned surface from the triangulated plane-anchor fallback the renderer quietly fell back to. `accumulated` says whether the mesh covers more than the current view — fused by the renderer on the depth paths, accumulated by ARKit on `"lidar"` — which is what decides whether a snapshot holds the room or one camera position. The new `ViroWorldMeshSource` type documents what each source means for accumulation. Both need the matching renderer, which marshals them across each bridge.
- **`startRecording(outputDir, { depth: true })` records the device's depth, and `ViroARSceneNavigator` takes `depthCaptureEnabled` (iOS and Android).** With LiDAR on iOS or ARCore's Depth API on Android, the recording gains `depth/NNNNNN.png` (16-bit grayscale, millimetres) and `depth/NNNNNN_c.png` (8-bit confidence) at most every 100 ms, a `depth` line per frame in `session.jsonl`, and `"depth": true` in its header. Switching depth on reconfigures the AR session, which can make tracking jump, so set `depthCaptureEnabled` on the navigator when it mounts, not when recording starts; a recording started with `depth: true` without it, or on a device that cannot measure depth, is made as before and says `"depth": false`. `depthCaptureEnabled` is merged with what `occlusionMode`, `depthEnabled` and `worldMeshEnabled` ask of the session and never turns their depth off. `ViroRecordingOptions` is exported. A recording with more than about 54 minutes of depth (two files per frame, at most 65535 zip entries) cannot be uploaded, and `uploadScanRecording` says so. On Android the depth is ARCore's smoothed depth with its raw confidence, and `uploadScanRecording` zips `depth/` on both platforms, storing the PNGs. Needs `ViroKit` and `libViroReact.a` rebuilt on iOS, and the ViroCore AAR on Android.
- **Hand occlusion on Meta Quest passthrough (`handOcclusion`, `handOcclusionMode`, `handOcclusionInflateMm` on `ViroVRSceneNavigator` and `ViroXRSceneNavigator`; `VRModuleOpenXR.setHandOcclusion(viewTag, enabled)`).** Each eye, the tracked hands are drawn depth-only before the scene, so the wearer's real hands show through virtual content in front of them. Off by default, and draws only while passthrough and hand tracking are both on. `handOcclusionMode` is `"mesh"` (default; the runtime's hand mesh, falling back to capsules without XR_FB_hand_tracking_mesh) or `"capsules"`, and `handOcclusionInflateMm` (default 2) grows the occluder past the tracked hand. Not applicable on iOS or visionOS. Needs the `viro_renderer-release.aar` and `react_viro-release.aar` built from ViroCore with ReactVision/virocore#425.
- **iOS Simulator builds (`ViroKit.xcframework`, `ViroReact.xcframework`).** ViroKit and the prebuilt bridge archive each ship a simulator slice (arm64 and x86_64) beside the device one, so an app using Viro builds and runs in the simulator.
- **Capture guidance for recording a place (`createViroCaptureGuidance`, `useViroCaptureGuidance`).** Live hints while an AR recording is made for a VPS scan: turning too fast (`fast`), pointing at the floor or ceiling (`pitch`), standing too close (`close`) and pointing at nothing with detail (`blank`), plus a count of tracking jumps. The engine is pure and takes poses, centre hit distances and ticks; the hook samples the centre hit test every `intervalMs` (default 250), gives up on one still pending after `hitTestTimeoutMs` (default 1000), and returns the hint and an `onCameraTransformUpdate` handler to pass to `ViroARScene`. Hints are ids, so the app supplies the wording. `VIRO_CAPTURE_RULES` holds the default thresholds, and `rules` overrides any of them.
- **`useViroTrackingReady(state, { normalMs, limitedMs })`.** Ready once tracking has been normal for 1 s, or limited for 4 s, and never while unavailable, the wait before a recording is worth starting. `getLimitedSeconds()` reports how long tracking spent other than normal.
- **`onTrackingUpdated` on `ViroARSceneNavigator`.** Receives the current scene's tracking updates, so an app no longer mounts a scene only to pass them up through `viroAppProps`. The scene's own `onTrackingUpdated` is still called first. `ViroXRSceneNavigator` passes it on, except on Quest and visionOS.
- **`ViroARTrackingReasonConstants.TRACKING_REASON_INSUFFICIENT_LIGHT` (4).** Android already sent it; iOS does not report it.
- **The rest of Studio's VPS device routes:** `listLocations`, `getLocation`, `createLocation`, `renameLocation`, `deleteLocation`, `listScans` and `deleteScan`, with `limit` and `cursor` paging on the lists, and `getVPSServerAddress`. `getLocationFileDownload(locationId, kind)` and `getScanFileDownload(scanId, kind)` give a signed link to any file of a location's active scan or of one scan. Each takes a `ViroVPSConnection` last, like `findNearbyLocations`.
- **`ViroVPSErrorCodes`,** the codes viro itself gives a `ViroVPSError`, as constants.
- **`onProgress(sentBytes, totalBytes)` on `uploadScanRecording`,** at most four times a second, on iOS and Android. If Android restarts the transfer, the count starts again from 0.
- **`stopRecording()` resolves to a `ViroRecordingResult`** once video.mp4, session.jsonl and any depth files are complete: `{ success, error?, durationSec, frames, depthFrames, gpsFixes, bytes? }`. It resolved to nothing before, so an app had to wait for the files and read session.jsonl to learn what was recorded.
- **`isRecordingSupported({ depth })` on the AR scene navigator.** On Android it answers false until the AR session has started, so ask after the first tracking update.

- **`Viro3DObject` reads glTF `KHR_texture_transform`, `KHR_node_visibility` and `KHR_animation_pointer`, texture coordinate sets and emissive textures (`libViroReact.a`, `react_viro-release.aar`, virocore 3.1.0).** A texture's offset, rotation and scale apply, and a texture can sample `TEXCOORD_1` or a later set; one transform and one set apply per material, chosen by its base color texture. Hidden nodes load hidden with their descendants. Animation pointers drive node visibility, `baseColorFactor`, `emissiveFactor` and the base color texture's transform, and play under the glTF animation's name with its other channels; pointers at a node's transform or weights play as ordinary channels, and others are skipped with a warning. An emission texture scales the emissive color (not yet on visionOS).

### Changed

- **VPS calls go to Studio, and need no address or credentials (`ViroVPS`, `ViroVPSClient`, `ViroVPSMapDownload`, `ViroVPSQuery`, `ViroVPSScanUpload`).** Studio now serves every VPS call but image search and server-mode frames, which go to the VPS server whose address Studio gives out (`GET /vps/server`, asked at most once an hour), so a VPS server that is down stops only those two. `<ViroVPS>`'s `endpoint` (now Studio's address) and `credentials` are optional: the address defaults to the Studio session's, else `https://platform.reactvision.xyz`, and the credential to the session or the `rvApiKey` and `rvProjectId` set in viro's Expo plugin, so an app that has those passes nothing. `serverEndpoint` overrides the VPS server's address, and a call to the default address is pinned to its database region as co-location rooms are. The functions take a `ViroVPSConnection` (`endpoint`, `serverEndpoint`, `credentials`, `appUserId`) as their last, optional argument in place of the leading `endpoint, credentials`: `findNearbyLocations(lat, lon, radiusMeters?, limit?, connection?)`, `findNearestMap(lat, lon, radiusMeters?, connection?)`, `getLocationMapDownload(locationId, connection?)`, `getScan(scanId, connection?)`, `queryLocationsByImage(frame, options?, connection?)` and the rest alike. A Studio scene bound to a location now tracks on the device without a VPS server address in its data; the address is used for server mode only, and `VPS_NOT_CONFIGURED` and `VPS_ENDPOINT_NOT_HTTPS` are gone. Server mode without a VPS server ends with `VPS_SERVER_NOT_CONFIGURED`.
- **`uploadScanRecording(target, outputDir, options?)` sends the recording straight to Storage and keeps going in the background (`ViroVPSScanUpload`, `libViroReact.a`, `react_viro-release.aar`).** Studio creates the scan and admits the upload, answering with a signed upload URL; the device sends the zip there and then tells Studio it arrived. The transfer runs in an iOS background `URLSession` or an Android WorkManager job, so it goes on while the app is in the background, and finishes on its own if the app has gone by then. `options` carries the connection too, and the navigator's `uploadScanRecording` takes the same arguments. Studio keeps the recording only while it is processed unless `keepRecording` is true, which merging a location's scans needs. A recording too long or broken to process is reported as a failed scan after the upload, no longer refused during it. When the recording is stored but Studio could not be told (no answer, a 5xx, an expired session), the call answers with the scan still in `awaiting_upload`, which Studio queues by itself within a minute; it throws only when Studio says the stored recording is wrong or the scan is gone. The native `rvUploadScanRecording` is replaced by `rvPrepareScanRecording`, `rvTransferScanRecording` and `rvDiscardScanRecording`. The zip waits in app-private storage (iOS `Library/Application Support/ViroVPSUploads`, excluded from backup; Android `files/viro-vps-uploads`) and is deleted when the transfer ends, or after 7 days. On iOS an app may call `[VRTVPSUploadSession handleEventsForBackgroundURLSession:completionHandler:]` from its app delegate so an upload that finished while the app was gone is completed in that background launch; without it Studio completes it. On Android the bridge now depends on `androidx.work:work-runtime:2.9.1`, which `react_viro` declares, so apps need no setup. WorkManager adds the `WAKE_LOCK`, `ACCESS_NETWORK_STATE`, `RECEIVE_BOOT_COMPLETED` and plain `FOREGROUND_SERVICE` permissions but no foreground-service type, and before Android 12 the job shows a low-importance "Uploading scan" notification (bridge strings `viro_vps_uploads_channel` and `viro_vps_upload_notification`, which an app can override).
- **The Meta Quest menu opens on the left controller's menu button, not Y (`StudioSceneNavigator`).** With hands, a pinch with the palm facing the wearer opens and closes it too, Meta's hand equivalent of that button. B closes the menu while it is open, and exits the scene otherwise.
- **B dismisses a Meta Quest ALERT panel before it exits the scene (`StudioQuestAlertOverlay`).** B exited the scene with an ALERT showing, where going back should dismiss it first, as its OK button does. With the menu open as well, B closes whichever of the two appeared last.
- **The Meta Quest panels are drawn at a quarter of their size (`StudioQuestSceneHudOverlay`, `StudioQuestAlertOverlay`, `StudioQuestLoadScene`, `StudioARScene`).** The menu, the status panel, the loading panel, an ALERT, the placement prompt and "No assets to display" were sized to be read at arm's length and filled much of the view. They are now drawn at a quarter of that size, and the status panel placed below an alert or the prompt still clears it.
- **The Meta Quest scene HUD opens centred where the wearer looks, and the placement prompt appears in front of the wearer (`StudioQuestSceneHudOverlay`, `StudioARScene`).** The closed HUD sat below the centre of the view, so a status shown after the menu closed opened with its top edge at the centre. It is now centred, and moves below the centre only while an ALERT, the placement prompt or a notice is in view. The tap-to-place prompt was fixed at the scene origin and could be out of view; each asset's prompt is now placed in front of the wearer when it appears and stays there.
- **On Meta Quest the left menu button and the palm menu pinch no longer exit a scene (`viro_renderer-release.aar`).** Meta's guidance gives that button, and the pinch with the palm facing the wearer that stands in for it with hands, to an app's own menu, and B to going back. Both reported the back button, so `ViroQuestEntryPoint` exited the scene on them. They now reach a `ViroController`'s `onClickState` and `onClick` with source 13 and nothing else: no node is clicked, and no `hardwareBackPress` is sent. The pinch now works with either hand, so a left-handed wearer has it too, and no longer also reaches the scene as a select: the rest of a menu pinch used to arrive as one about 0.1 s after the menu event, so closing a menu with it clicked or placed whatever the hand pointed at. B still exits. An app that wants the menu button to exit has to handle source 13 in its `ViroController`.
- **On Meta Quest, Y goes back as B does (`viro_renderer-release.aar`).** Meta's platform treats Y as a back button too. Y still reports its own source as well, and like B no longer gives the click pulse.
- **Studio scenes with plane detection use the room's planes on Meta Quest (`StudioARScene`).** Outside a shared session a Quest scene rooted in `ViroScene`, so an AUTOMATIC or MANUAL scene placed its assets at the scene origin and never on a surface. When the wearer has granted spatial data, such a scene now roots in `ViroARScene`, where Space Setup's room model arrives as planes. AUTOMATIC places on the first surface in the scene's direction, and MANUAL shows those surfaces with a prompt in the headset to pick one. A horizontal scene takes only surfaces that face up, since the room model reports the ceiling as a horizontal plane too. Without the permission, or when no plane arrives within 3 seconds, the assets are placed as a NONE scene's are, as before.
- **`ViroXRSceneNavigator` takes `questPermissions` (Meta Quest).** It asked for spatial data and the headset camera before the first launch whatever the app declared, and Horizon OS opened its prompt activity even for an undeclared permission it then skipped. `questPermissions` picks `"spatialData"`, `"headsetCamera"`, both (the default) or neither. `StudioSceneNavigator` asks for neither at launch: its first plane scene outside a shared session asks for spatial data inside the headset, once a session, and so does a plane scene a shared session leaves.
- **Meta Quest opens a Studio scene's headset view at once (`StudioSceneNavigator`).** It waited on the 2D panel for the scene's data. The headset view now opens as the navigator mounts, with a loading panel in front of the wearer until the data arrives. A failed load shows there too, with Retry and Exit, and `onError` is still called. `loadingView` shows only on the 2D panel behind the headset view, and a plane scene's spatial data prompt opens inside the headset, since the scene is not known at launch.
- **The Expo plugin declares the Horizon OS SDK as `<metavr:uses-metavr-sdk>` (`android.questHorizonOsSdk`).** Horizon OS logs `<horizonos:uses-horizonos-sdk>` as deprecated at install and reads Meta's documented metavr element. The versions are unchanged, and the plugin removes the horizonos element and its namespace from a manifest an earlier prebuild left.
- **A co-location failure is explained by its error code (`StudioColocationIndicator`, `StudioQuestSceneHudOverlay`).** The failed state's message can be a transport error or a server's text, such as a Java connection exception, and the indicator and the Quest HUD showed it as it came. They now show a sentence for each error code, worded for the device, and the message stays in `onColocationStateChange` for logs.
- **A Meta Quest build declares minSdkVersion 32 and `installLocation="auto"` (Expo plugin, `android.questMinSdkVersion`).** The Horizon Store's upload check rejects a minSdkVersion outside 29 to 34 and an installLocation other than `auto`, and a Quest build had React Native's default of 24 and no installLocation. 32 is Meta's recommended value. The plugin only raises minSdkVersion, and a value above 32 leaves out headsets on Horizon OS before v76, which run Android 12.
- **A Meta Quest build no longer declares NFC (Expo plugin).** `viro_renderer-release.aar` declares it to detect a Cardboard viewer, and the store's review expects every declared permission to be used. The plugin removes it from a Quest build's merged manifest unless the app declares it itself.
- **A Meta Quest build declares a network security config (Expo plugin).** The Horizon Store requires one (VRC.Quest.Packaging.4), and a Quest build had none. The plugin writes `res/xml/viro_network_security_config.xml` and sets `android:networkSecurityConfig` to it, unless the app sets its own. From Android 7 the config overrides `android:usesCleartextTraffic`, so each source set's copy carries that manifest's own value: plain http stays allowed in debug builds, which load the JS bundle over it, and stays blocked in a release build unless the app's manifest allows it.
- **A Meta Quest build's launching activity sets `excludeFromRecents` and the `com.oculus.intent.category.2D` category, and VRActivity declares Meta's recommended `configChanges` (Expo plugin).** Meta's release manifest rules require `excludeFromRecents="true"` on the activity that launches the app, and its guide for apps with a panel and an immersive view has each activity's intent filter say which of the two it renders (`2D` or `VR`). The launching activity did neither. VRActivity's `configChanges` lacked `density`, `navigation` and `screenLayout`, so one of those changes would recreate it and end the scene.
- **The Meta Quest panels look like Meta Horizon OS panels (`StudioQuestAlertOverlay`, `StudioQuestSceneHudOverlay`, `StudioQuestLoadScene`).** The menu, the status panel, the loading and failed-load panel and an ALERT were translucent rectangles with centred text, and their items read `[ Exit ]`. Each is now an opaque dark card with rounded corners and its text aligned left, and the menu's card is wide enough to keep its hint on one line. Menu items and the Retry and Exit buttons are grey rounded buttons, and an ALERT has a blue OK button, which a long message replaces with Next and a page count until its last page; only that button closes an ALERT, where a click anywhere on it did. An ALERT's text no longer shrinks to fit, since at the new size the smallest step was too small to read: a long message goes on more pages instead. The cards are opaque because over passthrough a translucent panel let the room, and the scene behind it, show through far more than its alpha suggested.

- **`minConfidence` is documented per platform (`ViroWorldMeshConfig`).** On iOS it excludes samples below the threshold. On Android it is not a cutoff: ARCore pairs its confidence image with the raw depth estimate while the mesh is built from the dense, smoothed one, which has no confidence of its own, so applying it as a cutoff discarded most of a well-lit wall at the default. The value is kept as a per-sample weight for fusion.
- **`ViroVPSScan.quality` is typed (`ViroVPSScanQuality`) and carries `mesh_confidence` (`ViroVPSMeshConfidence`).** The backend scores how far to trust a scan's mesh: `good`, `fair` or `poor`, with `reasons` for whoever recorded (blank walls, a fast sweep, a track that jumped) and the signals behind them. It never decides whether the map is accepted, and is null without a mesh or on an older backend. The known measures keep their number types and `server_only` is a boolean; other keys read as `unknown` instead of `number | null`. `ViroVPSMapDownload.quality` has the same type. Both types are exported.
- **Calls that do nothing on a platform say so once instead of failing silently:** `resetARSession` and `setWorldOrigin` on Android, `ViroARObjectMarker` on Android and Quest, and scene navigation in the web `ViroARSceneNavigator` and `Viro3DSceneNavigator`. `depthDebugEnabled` is documented iOS only. (#582)
- **The scene navigators apply the `style` prop (`ViroARSceneNavigator`, `Viro3DSceneNavigator`, `ViroVRSceneNavigator`, `ViroSceneNavigator`).** It was dropped through a comma expression, so a `style` an app passed never took effect; it now goes on a View that wraps the native navigator, which keeps the container style alone. On Android a style `position` reaching the native view's own `position` prop, a 3D vector, threw and left a release build on a blank screen (`StyleSheet.absoluteFill` did it). The navigator's native calls (recording, screenshots, VPS and the rest) still go to the native view, not the wrapper. Check the layout of any navigator you give a `style`.
- **`ViroARSceneNavigator` honours `cloudAnchorProvider` and `geospatialAnchorProvider` when `provider` is not set.** 3.0 always overrode them with `reactvision`. An app that still passes `cloudAnchorProvider="arcore"` now uses ARCore Cloud Anchors, which needs a Google Cloud API key; remove the prop, or pass `provider`, to keep ReactVision's.
- **Android: a few calls behave differently (`MediaCapture`, `ViroARSceneNavigator`).** `startVideoRecording` fails with error 1 when `RECORD_AUDIO` is denied, where iOS records without sound; `takeScreenshot` keeps only the last path segment of its file name (`"dir/shot"` saves as `shot.jpg`); and `projectPoint` / `unprojectPoint` on a stale view reject instead of never settling, so give them a `catch`.
- **The iOS binaries are xcframeworks (`ios/dist/ViroRenderer/ViroKit.xcframework`, `ios/dist/lib/ViroReact.xcframework`).** They replace `ViroKit.framework` and `libViroReact.a`. `ViroReact.xcodeproj` stages each build into the xcframework, replacing only the slice it built and skipping a simulator build that lacks arm64 or x86_64. The podspec reads the device slice and adds `-ObjC` to the app, which CocoaPods does not do for a static-library xcframework, and `check-ios-bridge.sh` and `prepare_release.sh` fail when a simulator slice is missing or its bridge classes differ from the device slice's.
- **The Expo plugin no longer excludes arm64 from simulator builds (`withViroIos`).** `EXCLUDED_ARCHS[sdk=iphonesimulator*] = arm64` dated from Intel Macs, and on Apple Silicon it left the simulator no architecture to run. The plugin now removes that value where an earlier prebuild wrote it.
- **`ViroVPSScan` types `outputs`, `keep_recording`, `app_user_id`, `queued_at`, `started_at` and `finished_at`,** which Studio already sent, and `mesh_quality`, which a server older than mesh quality leaves out. Code that builds `ViroVPSScan` objects by hand must add the first six. `ViroVPSMapDownload` types `geo`.
- **`uploadScanRecording` reads credentials again just before sending,** so the complete call carries current ones rather than those read before zipping. A credentials function is now called twice per upload.
- **Scenes rendered by `ViroARSceneNavigator` remount once after upgrading,** because each is now wrapped in the provider that relays tracking updates.

### Fixed

- **A GLB with animation pointers loads (`Viro3DObject`, virocore 3.1.0).** The glTF parser required every animation channel to target a node, which glTF 2.0 does not, so such a file failed to load.
- **Emission shows on physically based materials (virocore 3.1.0).** The PBR shading rebuilt the output color without the emissive term, so a glTF `emissiveFactor` or an emissive color on a PBR material never showed; visionOS had no emissive term on that path at all.
- **Opaque glTF materials are opaque (`Viro3DObject`, virocore 3.1.0).** The alpha of a base color texture or of vertex colors made meshes marked `alphaMode: OPAQUE` see-through; it is now ignored, as glTF asks. The node's `opacity` still fades them. Masked materials (`alphaMode: MASK`) are opaque where they pass the cutoff.
- **Blended glTF materials no longer hide what is behind them (virocore 3.1.0).** They wrote depth, so a nearly transparent decal cut a hole in the mesh drawn after it.
- **GLB characters whose rig animates a node above each joint move (virocore 3.1.0).** Such a rig played in its bind pose: its bone tree was built from direct parents only, and an animation of the in-between nodes was not treated as skeletal.
- **A GLB whose animation samplers omit `interpolation` loads (virocore 3.1.0).** glTF makes it optional, meaning linear.
- **Parts of an animated GLB no longer vanish up close (virocore 3.1.0).** A skinned mesh was culled by its bind-pose bounds, so a character's eyes could disappear as the camera came near.
- **A GLB with 8-bit indices draws (virocore 3.1.0).** They were drawn as 32-bit indices on GL; they are widened to 16 bits when loaded.
- **Web: skinned GLBs draw (virocore 3.1.0, viro-web-renderer 1.1.0).** The vertex shader took bone indices as signed while glTF's joints are bound unsigned, which WebGL refuses.

- **Studio scenes render on visionOS (`StudioARScene`).** A Studio scene rooted in `ViroARScene` on visionOS, which renders null there, so the scene was blank; the navigator already opened the ImmersiveSpace for it. It now roots in `ViroScene`, as on Meta Quest, while it loads and in a shared session too: Quest's session exception exists for its navigator's shared-frame calls, which visionOS does not make.
- **iOS: `maxMemoryMB: 0` and `voxelSize: 0` keep the current value (`VRTARSceneNavigator`).** As on Android. A 0 MB budget reached the fused volume as 1 MB and started evicting the room almost at once.
- **A VPS error the platform's gateway answers itself keeps its code (`ViroVPSClient`).** The gateway answers some requests without reaching a function, such as 404 `NOT_FOUND` for one that is not deployed, with `code` and `message` at the top of the body instead of under `error`. That error came back with no code, so server mode retried it every second instead of ending. `ViroVPSError` now takes the gateway's code and message when the body has no `error`; the gateway's numeric code on a refused JWT is left out.
- **A VPS request with no answer now fails (`ViroVPSClient`, `ViroVPSMapDownload`).** No call to vps-server had a timeout, so a stalled map download left a Studio scene on `searching` with no error and no retry. A call now fails with `NETWORK_ERROR` when its answer has not fully arrived after 30 s, and a file from a signed link after 30 s plus a second for every 100 KB it holds (five minutes when its size is not known), which a Studio scene retries with backoff. The limit covers the body as well: under Expo, `fetch()` resolves when the headers arrive.
- **A Studio scene stops downloading a map that keeps failing (`StudioARScene`).** A map that failed to load, or went away, was downloaded again every minute for as long as the scene was on screen. It is now retried four times (2, 4, 8 and 16 s apart), then the scene stays in `error` until the host calls `retryVps()`. A failure on the way to the map, such as no network or the server's own trouble, is still retried for as long as the scene is on screen.
- **A Studio animation can follow one that started before its model loaded (`StudioARScene`).** An animation requested before its model loads, such as an On Load one, runs once the model loads, but the scene did not count it as playing. The next animation on that model was then started as if the model were idle, and the native side refused it while the first one ran: after an On Load loop, an On Click animation on the same model did nothing. It now cuts into a loop or an interruptible animation, and waits for one that is neither.
- **A Studio scene on Meta Quest keeps tap-placed models and the co-location shared frame in the room when the wearer recentres (`StudioARScene`, `StudioColocationController`).** Both sat at world coordinates, which a recentre moves. In a scene on the room's planes, tap-placed models now sit under a node that takes each `onRoomMoved`, so they stay where they were placed, as the plane content does; a model dragged after it was placed keeps where it was dragged to. A co-location session moves its anchor's pose the same way, so its content stays aligned with the room and with the other devices. In a scene without planes everything still follows the wearer, which Meta's store requires of a recentre.
- **A top-level node in a `ViroARScene` on Meta Quest no longer asks for a world anchor (`VRTNode`).** On Android each node at the root of an AR scene asks for an anchor, up to three attempts a second apart, and only ARCore can make one, so on Quest every attempt failed and logged "Failed to create an anchored node". A scene in an OpenXR view now leaves the node at its position without asking, which is where the failed attempts left it.
- **Switching from one AR scene to another on Meta Quest no longer logs a passthrough error (`viro_renderer-release.aar`).** The renderer started passthrough again while it was running, which the runtime refuses.
- **Meta Quest panels draw over scene objects in front of them (`StudioQuestSceneHudOverlay`, `StudioQuestAlertOverlay`, the Quest placement prompt).** An object nearer than a panel, 1.2 m for the menu and alerts, covered it. The panels now draw after the scene with depth reads off (`renderingOrder` from 1000 up), and a panel with no background gets an invisible depth plate behind its text. The renderer draws the aim laser after them (`viro_renderer-release.aar`).
- **A click between the Meta Quest menu's lines no longer reaches what is behind the panel (`StudioQuestSceneHudOverlay`).** The panel's background let clicks through, so one that missed a line went to whatever was behind the panel, such as an asset that runs a function when clicked. The closed panel, which has nothing to click, still lets clicks through.
- **A Meta Quest placement aimed through a panel's text lands where it points (`StudioQuestText`).** Text took a click even with nothing to do on one, so a placement aimed through the placement prompt, a notice, or the scene name and status put the asset on the panel. Text with no `onClick` now lets the click through.
- **Only a trigger or pinch selects in a Studio scene on Meta Quest (`StudioARScene`, `viroNodeFactory`, `StudioQuestAlertOverlay`, `StudioQuestSceneHudOverlay`).** A `ViroController` and every node with a click handler hear every button, so Y, A, B, X and the grips placed the pending tap-to-place asset, ran an asset's On Click function and dismissed an alert, and the menu items ignored only Y. Tap-to-place, On Click, the alert and the menu items now take the triggers and pinches alone. The controller also reports a click on a panel's item before the item does, so choosing a menu item or dismissing an alert placed the asset too. Placement now waits while the menu or an alert is open.
- **A Meta Quest placement aimed at nothing lands along the controller's ray (`StudioARScene`).** With nothing under the controller, a tap-to-place asset went 1.5 m along where the wearer was looking, wherever the controller pointed, though the prompt says to point. It now goes 1.5 m along the ray that clicked. In a scene without planes, that was every placement.
- **A long Meta Quest ALERT fits its text and the view (`StudioQuestAlertOverlay`, `StudioQuestSceneHudOverlay`).** The title and message had fixed boxes, so a long message overlapped the title. Both are sized to their wrapped text. The panel follows the head, so text outside the view could never be read: it is centred where the wearer looks and reaches at most about 14° above and below. A message too long for that is shown a page at a time. The status panel placed below an alert now hangs from the alert's bottom edge. Its top edge sat above it, so the alert covered the scene name.
- **A wrapped line in the Meta Quest menu and status panel no longer draws over the lines around it (`StudioQuestSceneHudOverlay`).** Each line had a fixed box, one line tall except for a session's detail, which had three, so a menu item, scene name or status that wrapped, or a detail longer than three lines, drew over its neighbours. Each line's box and the panel's height now follow the wrapped text.
- **A Meta Quest status change no longer shows for a frame at the old position (`StudioQuestSceneHudOverlay`).** The panel was placed in an effect after the new status had rendered. It is placed in the same render, as the menu is.
- **"No assets to display" appears in front of the wearer on Meta Quest (`StudioARScene`).** It sat 2 m from the scene origin, which is fixed in the room and often out of view. It is now placed the way the placement prompt is, and drawn sharp.
- **Studio content on a plane faces the wearer on Meta Quest (`StudioARScene`).** It took the plane's own heading, which on Quest comes from the room model and can point any way, so content the editor shows in front of the viewer could land beside or behind the wearer: in a test room, about 0.9 m behind. The content is now turned about the plane's normal so that the scene's -Z, which the editor shows running away from the viewer, points the way the wearer faces when the plane is found or picked, and it stays hidden until then. A Quest host turns a shared session's origin the same way. A wall keeps the plane's heading, since the editor leaves a wall's facing open, and phones are unchanged.
- **A plane scene's spatial data prompt opens over the headset view on Meta Quest (`VRLauncher.requestPermissions`, `StudioARScene`).** `PermissionsAndroid` asks through the React context's current activity, which stays the app's 2D panel while the headset view runs, so the prompt opened over the panel, the headset view closed, and after Allow the wearer had to press "Enter immersive view" to get back to the scene. `VRLauncher` gains `requestPermissions(permissions)`, which asks through the headset view's activity and resolves as `PermissionsAndroid.requestMultiple` does, or to null when no headset view is open. A Studio plane scene asks through it, and falls back to `PermissionsAndroid` on a binary without it.
- **Studio text assets are sharp on Meta Quest (`viroNodeFactory`).** They were rasterised at 20 px and stretched over 20 cm. On Quest they are drawn 8 times larger under a node scale divided by 8, with the same world size and line budget, and a scale animation on a text is divided to match (`animationRegistry`). Advances round at the larger size, so a rare string can wrap one word differently.
- **A Studio asset that fails to load no longer freezes the app (`viroNodeFactory`).** Its error was logged with the React event as an argument, and that event holds the fiber tree. An error reporter that records console arguments, such as Sentry's breadcrumbs, walked all of it on the JS thread until the heap ran out (3 GB on a Meta Quest 3, about three minutes after an image that could not be decoded). The log now carries the error message.
- **The right eye on Meta Quest clears its depth buffer (`viro_renderer-release.aar`).** It was not cleared when the left eye ended on a material that does not write depth, such as the aim laser, so the right eye drew against stale depth.
- **A click goes to what is drawn on top, which is not always the nearest object (`ViroKit`, `viro_renderer-release.aar`).** An object between the user and a panel drawn over the scene (a higher `renderingOrder` with `readsFromDepthBuffer: false`) took clicks aimed at the panel, such as the Meta Quest menu's. Within one `renderingOrder` the nearest object still takes the click, so a scene that sets no `renderingOrder` is unaffected.
- **A controller click on nothing reaches `ViroController`'s `onClick` again (`ViroKit`, `viro_renderer-release.aar`).** Since 3.0.0 a click completed only when its press and release resolved to the same node that takes clicks, so a click on open passthrough, or on a node with no click handler, sent `onClickState` for the press and release but never `onClick`. On Meta Quest that left tap-to-place, which places on the controller's `onClick`, with no way to place there. Such a click now completes for the `ViroController` again, as before 3.0.0, with no node and the release's hit position, or no position on the background. No node's click handler receives it.
- **Meta Quest makes each eye's framebuffer once (`viro_renderer-release.aar`).** Every eye of every frame deleted its framebuffer and made another, with a new full-size depth buffer.
- **Meta Quest no longer writes each eye's depth buffer back to memory (`viro_renderer-release.aar`).** Nothing reads it after the eye is drawn, and writing it out cost up to about 1.7 GB/s of memory traffic at 72 fps.
- **Meta Quest hand input releases and presses once (`viro_renderer-release.aar`).** A pinch or grab held when its hand stopped being tracked never released, so a drag it started stayed open; a fist made during a palm pinch was reported as a grip press; a hand and a controller active on one side could each press the same source; and a pinch read without Meta's hand data had no release margin.
- **Closing a scene on Meta Quest no longer logs an OpenXR loader error (`viro_renderer-release.aar`).** The renderer destroyed its input action set after the OpenXR instance, which the loader refuses.
- **A video no longer aborts the app on Meta Quest (`viro_renderer-release.aar`).** The renderer looked up the video player's Java class from its own native thread, which cannot see app classes.
- **Text no longer disappears after a front-culled material (`ViroKit`, `viro_renderer-release.aar`).** Once a material with `cullMode: "Front"` drew, every later back-culled draw in the frame culled front faces instead, so text vanished and closed meshes drew inside out.
- **Text sits where its vertical alignment puts it (`ViroKit`, `viro_renderer-release.aar`).** Lines were laid out as if each line's box started at its baseline, leaving out the part of the line below it. Centred text, the default, drew above the centre of its box by half the font's ascent less its descent, about a third of the font size in Roboto; top-aligned text sat a descent below the top of its box, and bottom-aligned text hung a descent below the bottom. Text in every alignment moves: in Roboto, centred text down by about a third of the font size, and top- and bottom-aligned text up by about a quarter. An app that offset its text to make up for the old position should drop the offset.
- **A scene on Meta Quest no longer crashes when its root changes as the headset view starts (`VRTScene`, `viro_renderer-release.aar`).** A plane-anchored Studio scene opens on an empty `ViroScene` and changes to a `ViroARScene` when the spatial data check answers. When that landed as the renderer started, either the removed scene's late `onSceneWillAppear` set tone mapping on its disposed native scene, or the startup's context hand-off installed the new scene's controller delegate a second time, which disposed it. Both crashed. A torn-down `VRTScene` now ignores the late callback, and installing a controller's current delegate again does nothing.
- **Going back to a scene keeps its `ViroController` on Android (`viro_renderer-release.aar`).** When the next scene had a `ViroController` of its own, installing it disposed the first scene's controller delegate, so going back installed a disposed delegate, which crashed.
- **A video on Meta Quest no longer keeps its player and surface in memory after it is released (`viro_renderer-release.aar`).** The renderer kept references to both on its own native thread, which never frees them.
- **An AR hit test on Meta Quest no longer keeps references to its results (`viro_renderer-release.aar`).** Each `performARHitTestWithRay` or `performARHitTestWithWorldPoints` call left references to its results and their arrays on the renderer's own thread, which never frees them, until the scene closed.
- **A plane scene on Meta Quest opened right after spatial data is granted gets its planes (`viro_renderer-release.aar`).** The renderer re-queries the room every 5 s and handed a new scene only the planes already found, so the scene waited past a Studio scene's 3 s wait for a plane and placed its content as if there were none. It now queries as soon as a scene attaches with no planes known.
- **A plane scene on Meta Quest places its content on the matching room plane nearest the wearer (`viro_renderer-release.aar`).** The room's planes arrive all at once, and a `ViroARPlane` took the first that matched, in whatever order the room query returned them: in a test room an AUTOMATIC scene went on a surface 3.6 m away and out of view, with one 0.1 m from the headset. The renderer now hands planes over nearest the wearer first. It also takes a room plane's alignment from the way it faces rather than its label, so the vertical side of a desk or other object no longer counts as a horizontal plane.
- **A video on Android keeps playing when it is paused and played again in quick succession (`viro_renderer-release.aar`).** The player checked a pause or play against a state it recorded only once the main thread had run the change, so a play that followed a pause within a few milliseconds was dropped. On Meta Quest the app's panel pauses about 20 ms before the headset view resumes, so a scene whose videos had started by then, as a scene with cached video does, left them paused and silent.
- **A desk on Meta Quest is classified as a table (`viro_renderer-release.aar`).** Meta labels a table `DESK` unless the app opts into its newer `TABLE` label, and only `TABLE` was mapped, so a desk's `classification` was `Unknown`. An app that reads it, or picks planes by it in `ViroARPlaneSelector`'s `onPlaneDetected`, now gets `Table`, as on iOS.
- **Android no longer logs an error for each Viro view a scene drops (`VRTViroViewGroupManager`).** A Viro view's context is the Activity, and React Native's drop logged "has a context that is not a ThemedReactContext" for every one, about 20 lines each time a scene closed. The manager now clears the view's focus and hierarchy listeners itself, which is all React Native's drop did for such a view.
- **`ViroARScene` sets its view's ref, as `ViroScene` does (`ViroARScene`).** Without it `setNativeProps` on an AR scene did nothing. In debug builds React DevTools also kept a closed AR scene's whole node tree once one of the scene's methods, such as a hit test, had called `findNodeHandle`: that call made React create the view's public instance after DevTools had filed the view under another key, so DevTools never removed it. With the ref, React creates the public instance as the scene mounts.
- **`ViroMaterial` types the colour write mask as the bridges read it: `colorWriteMask`, an array.** It was typed `colorWritesMask`, a single string, which neither bridge reads, so a material that set it wrote every channel. Set `colorWriteMask: ["None"]` (or the channels to write) instead.
- **The `vrInitialScene` docs say where Meta Quest's planes come from (`ViroXRSceneNavigator`).** They named live detection through XR_EXT_plane_detection, which Meta's runtime does not implement. On Quest the planes are the room model from Space Setup (XR_FB_scene), and need the spatial data permission.
- **The Expo plugin adds ARCore to the app's `<queries>` instead of replacing them.** It dropped the template's https entry, so on an Android 11 or later phone `Linking.canOpenURL` could report no app for a web link. Horizon OS answers true without it.
- **On Meta Quest, a failed photo, recording or scene change is reported in the headset (`sceneNavigationHandler`, the co-location controller).** TAKE_PHOTO, RECORD_VIDEO and NAVIGATION reported a failure with `Alert.alert`, which opens over the 2D panel, out of sight while the headset view runs. They now use the in-scene alert panel, as ALERT does.
- **The microphone prompt for a recording opens over the headset view on Meta Quest (`MediaCapture`).** It was asked through the 2D panel, which closed the headset view, as the spatial data prompt did before `VRLauncher.requestPermissions`. It is now asked through the live VRActivity.
- **A Meta Quest scene says when it leaves out image-triggered assets (`StudioARScene`).** Quest cannot track images, so those assets were skipped with only a console warning. The wearer now sees "Content that appears on an image is not shown on Meta Quest" for 8 seconds, or for as long as the scene shows nothing else.
- **A video on Meta Quest pauses when the headset sleeps (`viro_renderer-release.aar`).** A video's pause went through the renderer's task queue, which the Quest render loop stops running once the headset view pauses, and the view pauses before the pause is sent. A looping video therefore kept playing, with its sound, until the headset woke. The pause now also reaches the player at once.
- **A Meta Quest scene pauses its video and sound while Horizon OS has input focus (`VRTVRSceneNavigator`, `viro_renderer-release.aar`).** Opening the system menu with the Meta button, or a system dialog, left the scene's video and sound playing, and Meta's store requires a single-player app to pause then (VRC.Quest.Functional.2). The scene is now paused as it is when the app goes to the background, and resumed when focus returns, with each video and sound playing again only if its `paused` prop says so. The scene keeps drawing, and controller and hand input already stops while the menu is open.
- **Content on a Meta Quest room surface stays on it when the wearer recentres (`viro_renderer-release.aar`).** Holding the Meta button moves the space the scene is drawn in, and the room's planes were located only when first found, so a `ViroARPlane` and what sits on it moved with the wearer, off the real surface. The planes are now located again once the space has moved. Content placed at a world position, rather than on a plane, still moves with a recentre unless the app applies `onRoomMoved`.
- **`ViroKit.framework` targets iOS 15.1, the minimum `ViroReact.podspec` already declared (`ViroKit.framework`, `ViroKit.podspec`).** It was built for iOS 17.6, which links Objective-C runtime functions that exist only from iOS 16, so an app targeting iOS 15 would fail to launch on an iOS 15 device. `ViroKit.podspec` said 13.0 and now says 15.1.
- **A paused iOS video no longer starts again on its own (`ViroKit`).** The player's buffering observer could resume a video between `pause()` pausing the player and recording the pause, sound included. It now resumes only on the main queue, after checking the pause there, and a video asked to play shortly after it loads no longer waits for a buffering change to start.
- **A closing scene no longer risks a crash from its iOS videos' late callbacks (`ViroKit`).** A video's ready, buffering and warm-up callbacks run on the main queue some time after AVFoundation reports the change, and one that ran after the scene had freed the video read freed memory. They now do nothing once the video is gone.
- **Stopping an Android scan recording no longer logs `signalEndOfInputStream failed` (`viro_renderer-release.aar`).** The recorder ended its video stream with a call its encoder does not support, so it relied on the encoder having handed over every frame already, which an encoder that holds frames back would not have. It now ends the stream the way the encoder expects and waits for its last frames before finishing the mp4.
- **An Android video's play and pause reach the player in the order they were made (`viro_renderer-release.aar`).** A pause also goes to the player from the calling thread, so a play and a pause from two threads could reach the player in the opposite order and leave it paused while it reported playing.
- **`recenterTracking()` on Meta Quest no longer races the renderer or leaves the room's planes behind (`viro_renderer-release.aar`).** It replaced the scene's space on the UI thread while the renderer used it, and the planes stopped updating. The renderer now makes the change between frames and locates the planes again, a second recentre lands in front of the wearer, and `onRoomMoved` hears about it as it does a system recentre.
- **`Viro360Image` takes `stereoMode`.** Its type declared `steroMode`, which both bridges ignore, so the correct name failed type-checking. `steroMode` stays as a deprecated alias and is now applied. (#579)
- **`rvCreateSharedFrame` / `rvJoinSharedFrame` resolve `{ success: false }` outside Quest** instead of throwing `TypeError`. (#580)
- **Sounds seek to fractional seconds.** `seekToTime` on `ViroSound`, `ViroSpatialSound` and `ViroSoundField` truncated to whole seconds in both bridges. (#581)
- **VPS calls keep the app's own credentials off addresses that are not safe (`ViroVPS`, `ViroVPSClient`, `uploadScanRecording`).** The manifest key or Studio session token was sent to a custom `endpoint` or `serverEndpoint` given without `credentials`, and to the address `GET /vps/server` answered with, whatever its scheme. It now goes only to https or to http on localhost, a private network (10/8, 172.16/12, 192.168/16, 100.64/10 as Tailscale uses, IPv6 ULA) or a `.local` host, as for a scene's own VPS endpoint, and a refused address fails with `ENDPOINT_NOT_ALLOWED`; credentials passed in `credentials` are sent as before. The same check covers the upload and complete URLs of `uploadScanRecording()`.
- **`uploadScanRecording()` reports a native failure as a `ViroVPSError` and discards the zip.** A rejected native packaging or transfer call reached the caller as a raw error, and a rejected transfer left the zip on the device and gave no `scanId`. Both are `ViroVPSError`s now, the transfer's naming the scan to resume, and the zip is deleted.
- **The co-location hooks no longer stay `working` or throw on a native failure (`useViroColocationRoom`, `useViroColocation`).** A dependency change, or Strict Mode's second effect, left the room request's result dropped and the status `working` for good. A join that rejects is `failed`, a state or peer poll that rejects is skipped, polls no longer stack while native is slow, and leaving the room cannot reject unhandled.
- **Room requests time out, and a device id that failed once is asked for again (`ViroColocationRooms`, `getColocationDeviceId`).** A room request that never answered waited forever; it now fails after 30 s. A null device id from a transient native failure was kept for the process.
- **`<ViroSharedFrame>` and `<ViroARCloudAnchor>` survive a source change.** A stale acquire stopped the progress polling of the new one, a source that threw was not caught, and a resolve still running after a change or unmount could reach the new one; its result is now ignored. It is not cancelled: native can only cancel every cloud anchor operation on the navigator, which would also stop another component's. `<ViroARCloudAnchor>` takes `onLocalizeProgress` and `maxAttempts` and passes them on.
- **`ViroMaterials.createMaterials()` tolerates a missing texture or `semanticMask` labels, and leaves the caller's material alone.** A null texture threw, `semanticMask` without `labels` threw, and a texture with a `source` had it replaced in the caller's object. A texture that resolves to no asset now warns.
- **One failed poll no longer ends `<ViroVPS>` tracking.** A poll that errored or timed out set `error` at once and forgot the map had converged; the state changes after three in a row, convergence is kept across the error, and a poll left pending by an earlier session no longer blocks the next.
- **`ViroReplicationClient` operations say whether they were sent.** `claim()`, `release()`, `set()`, `delete()` and `clear()` return false while the socket is not open, where they dropped the operation without a sign. `error` is cleared by `connect()` and a welcome, and resync requests go out at most once a second.
- **`replace("key")` on the top scene no longer throws.** Naming the top scene without passing its definition released it and then re-added it with none, so rendering failed with a `TypeError`.
- **Scene state no longer leaks between scenes on pop or replace.** The scene stack is no longer modified in place, and scenes are keyed by their tag, not their position, so React no longer hands a scene the instance of its neighbour.
- **The navigators no longer modify `viroAppProps`.** `rootTag` is removed from a copy, so a frozen object (Redux, immer) no longer throws.
- **A scene's `passProps` cannot replace `arSceneNavigator` (`ViroARSceneNavigator`).**
- **Deprecation warnings (`ViroSceneNavigator`, `ViroARScene.onTrackingInitialized`, `Viro3DObject.highAccuracyGaze`) are logged once** instead of on every render, and the default `ViroSceneContext` no longer logs on every camera change.
- **The Expo plugin can run again over an existing `android/` and `ios/` (`expo prebuild` without `--clean`).** It appended its meta-data, launcher categories, `settings.gradle` and `app/build.gradle` lines and Podfile blocks on every run, so a changed `rvApiKey` kept the old key beside the new one. Each is now replaced in place (meta-data and `uses-feature` by name, the gradle and Podfile pieces between `@generated` markers, those an earlier version wrote included), and `uses-feature` entries from `app.json` or other plugins are kept. The Podfile check that raised unless `RCT_NEW_ARCH_ENABLED=1` is gone, as it aborted `pod install` on React Native versions where the New Architecture is always on. The plugin reads the options it is called with, so registering it without options no longer throws, and a missing Podfile or a failed write now fails the prebuild instead of being logged. A prebuild over a native template that lacks a line the plugin edits now stops with a message naming it, where it used to write a broken file; and the `MainApplication` package line is added once, not rewritten, so changing `xRMode` still needs `expo prebuild --clean`.
- **`react` is a peer dependency only.** It was also listed in `dependencies` as `~19.2.3`, so an app on React 19.0 or 19.1 got a second, nested React and hooks failed with "Invalid hook call". The peer range `>=19.0.0` is unchanged.
- **Two `pop()` calls in one tick no longer pop the root scene.** The root guard read the stack before the first pop applied; each pop now counts against the stack as it is when it runs.
- **iOS bridge hardening (`VRTUtils`, image and HDR loaders, `VRTARTrackingTargetsModule`, Studio and VPS modules).** Downloads share one URL session and fail on a non-2xx status instead of decoding an error page; a failed HDR download is reported and uses a unique temporary file; tracking target promises settle on every path; nil strings, providers and video qualities no longer crash a conversion or comparison; view lookups after module teardown settle instead of hanging; the AR frame observer is not added twice; registered material definitions survive clearing GL materials; monocular depth settings apply once the AR view exists. The podspec now keeps `VIRO_ONNXRUNTIME_AVAILABLE` when `onnxruntime.xcframework` is vendored into `ios/dist/Frameworks` (the published package does not include it), which compiles the in-package ONNX path for the first time in that setup.
- **Android bridge hardening (`RVHttpClient`, `VpsScanUpload`, `MediaCapture`, the scene navigator modules).** Requests with credentials go only to https or a local host (localhost, a private network including 100.64/10, IPv6 ULA, `.local`), the same rule as in JS, and no longer follow redirects; downloads are capped and multipart names sanitised; the upload worker reads only zips from its uploads folder; promises from a stale or missing AR view settle instead of hanging; the AR view pauses without a current activity, location start retries, and the library ships consumer keep rules for its JNI, WorkManager and React Native lookups, so a release build with R8 no longer strips them.
- **A scan upload that loses its connection fails with code `NETWORK_ERROR`.** It had no code, which read the same as a recording that could not be read. A refused certificate is not tagged.
- **An Android hit test always settles (`performARHitTestWithPoint`, the ray and position hit tests, the scene hit test).** The renderer held the result listener only weakly, so once the garbage collector took it the promise never settled; a recording that hit-tested every 250 ms lost one about 11 s in on a Pixel 6 Pro. Needs the matching `viro_renderer-release.aar`.
- **Android `getRecordingStatus()` returns `"Unsupported"` when the AR view cannot be found,** not `"UNSUPPORTED"`, matching every other path on both platforms.
- **iOS `ViroOrbitCamera` orbits its `focalPoint` when it also has a `position`.** The renderer adds the camera's position to the focal point it is given, so iOS orbited a point offset by `position`. The bridge now passes the focal point relative to `position`, and updates it when either changes, so it stays a world point as on Android.
- **`ViroAnimationDict` types animation chains (`ViroAnimations`, #600).** An entry may be an animation, the name of a registered one, or an array of these, nested to any depth, as both native parsers read it, so a sequence such as `{ float: [["floatUp", "floatDown"]] }` no longer needs a cast. `ViroAnimationChain`, `ViroAnimationDict` and `ViroRegisterableAnimation` are exported, and a `color` inside a chain is processed like one at the top level; it reached the native side unprocessed.

## v3.0.3 — 6 October 2026

### Added

- **A menu inside the Meta Quest headset view (`StudioSceneNavigator`).** The left controller's Y button opens it, centred where the wearer is looking, and closes it. It shows the scene name, a shared session's status and join code, the buttons the host passes in the new `questMenuItems` prop (`{ label, onPress }[]`, type `StudioQuestMenuItem`), and Exit. Pressing a button closes the menu. Nothing 2D can be seen from inside the headset, so this is where a host's scene actions go. Y only reaches the scene through its `ViroController`, so the menu has no hand-tracking equivalent yet; B and the left menu button still exit.
- **Expo plugin options for Meta Quest builds.** `android.questFeatures` turns off the capabilities an app does not use, each of which store review checks against the app: `colocation: false` drops `horizonos.permission.IMPORT_EXPORT_IOT_MAP_DATA`, `eyeTracking: false` removes `com.oculus.permission.EYE_TRACKING` and the `oculus.software.eye_tracking` feature from the merged manifest (the renderer AAR declares both), and `passthroughCamera: false` drops `android.permission.CAMERA` and `horizonos.permission.HEADSET_CAMERA`. All three default to true. `android.questHorizonOsSdk` sets the `<horizonos:uses-horizonos-sdk>` element the plugin now writes (minimum 69, the first version with hybrid apps; target defaults to the minimum). Without it Horizon OS logs that the app must declare a minimum version "to continue to access this SDK in the future".

### Changed

- **The Meta Quest scene HUD is placed in the room instead of following the head (`StudioARScene`).** It used to sit 1.2 m in front of the wearer at all times, with the scene name, status and Exit. It now appears in front of the wearer and stays where it was put: the scene name for 5 seconds after the scene opens, a shared session's status whenever it changes (until the session is live, then for 5 seconds), and the menu above. The "Scanning for planes" line is gone, since a Quest scene outside a shared session no longer looks for planes (see Fixed).
- **Meta Quest builds declare `horizonos.permission.HAND_TRACKING` in place of `com.oculus.permission.HAND_TRACKING` (Expo plugin).** Horizon OS logs the old name as deprecated and asks for the new one.
- **The Meta Quest boundary is hidden while a scene shows the room (Android renderer).** A `ViroARScene` on Quest renders over passthrough, and the boundary the wearer drew in the headset's setup was drawn over the room whenever they stood near or outside it. The renderer now asks Horizon OS to hide it while passthrough is on, through `XR_META_boundary_visibility`, and to show it again when a scene turns passthrough off. The Expo plugin declares `com.oculus.permission.BOUNDARY_VISIBILITY` on Quest builds, since Horizon OS hides the extension from an app without it. The renderer half is in virocore and ships in `viro_renderer-release.aar`.
- **Meta Quest builds no longer declare location permissions, and do not require `android.hardware.camera` (Expo plugin).** A Quest has no GPS, so the `reactvision` and `arcore` providers no longer add `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` to a build whose `xRMode` includes `QUEST`. The camera feature is declared with `required="false"` there. `android.permission.CAMERA` is no longer added a second time when another plugin already declared it, on any build.
- **Studio and co-location requests run in the platform database's region (`VRTStudioModule`, `ViroColocationRooms`).** Edge functions run in the region nearest the caller unless told otherwise, so a device far from London paid the distance on every query a function made: a scene load took 1.75 s run from us-east-1 against 0.6 s pinned. Scene, project and Studio API requests now send `x-region: eu-west-2` with an API key, and with a session on the default platform URL. `rvSetStudioSession` takes an optional `functionRegion` for a session on another URL and passes it to the renderer, whose cloud-anchor requests send it too. Co-location room calls to the default endpoint add the `forceFunctionRegion` query parameter instead, since in a browser the header would need a CORS preflight the platform does not allow. Cloud-anchor pinning needs the matching virocore and ReactVisionCCA builds.
- **A pinned request the region could not take is sent once more unpinned (`VRTStudioModule`, `ViroColocationRooms`).** The platform does not fail a pinned region over, so pinning turned an outage of one region's edge runtime into an outage for every device. A pinned request whose answer shows the gateway never reached the function, a 502, 503 or Cloudflare origin error (521 to 523, 525, 526, 530) with a non-JSON body, is sent again without the region. Every platform function answers JSON, and nothing a function may have answered qualifies (500, 504, 520, 524, 546), so no request runs twice. In `ViroColocationRooms` a network error, which is how a browser sees a gateway page without CORS headers, is resent only when a probe of the region fails too, so a connection that dropped after the call went out is never resent.
- **`getRecordingStatus` answers the same strings on Android as on iOS (`ViroARSceneNavigator`).** Android returned the Java enum's names (`NONE`, `RECORDING`, `IO_ERROR`, `UNSUPPORTED`) while iOS returned `"None"`, `"Recording"`, `"IOError"` and `"Unsupported"`, so no JS could switch on the result. Android now maps to the iOS strings, and the new `ViroRecordingStatus` type is exported. An app that matched the Android names has to switch to these.
- **`dist/` is no longer tracked in git.** `prepare` runs `build`, so `npm pack`, `npm publish` and an install straight from the repo all generate it, and `files` still ships it. The tracked copy had drifted from `components/` and kept orphans `tsc` never cleans.

### Fixed

- **Leaving the Meta Quest headset view goes back to the app's panel through Home (`exitVRScene`).** Finishing VRActivity on its own let Horizon OS place the panel again, often about a metre from where the wearer left it. `exitVRScene` now starts Home with the panel as its `extra_launch_in_home_pending_intent` before finishing VRActivity, which is how Meta's hybrid-app sample returns to its panel. This is in the bridge source and needs `react_viro-release.aar` rebuilt.
- **The Meta Quest scene menu and ALERT panel lay out on Quest (`StudioQuestSceneHudOverlay`, `StudioQuestAlertOverlay`).** Both were `ViroFlexView`s, whose children and background depend on Android's 2D layout pass: on Quest every line was drawn at the panel's centre, on top of each other, and the background never appeared. Each line is now positioned explicitly, in front of a `ViroQuad` background. The menu's background ignores events: clicks go to the nearest bounding box, and once the panel is turned the background's box is nearer than the lines', so no menu button could be pressed. Every line passes `textClipMode="None"`, since ViroText drops a line whose font is taller than its box, which hid the scene name and the hint.
- **A shared session that fails on Meta Quest says why inside the headset (`StudioQuestSceneHudOverlay`).** A host that clears its `colocation` prop on failure turned the state idle in the same tick, and the change of scene root that follows remounted the HUD, so the wearer saw only the scene reloading. The co-location store now keeps the last failure through that idle, and the HUD shows it for 5 seconds and in the Y menu until the next session is requested.
- **The Meta Quest in-scene text is sharp (`StudioQuestSceneHudOverlay`, `StudioQuestAlertOverlay`, the Quest placement prompt).** ViroText rasterises a glyph at its font size in pixels and stretches it over that many centimetres, so at 1.2 m the menu sampled about 2 texels per degree. Those texts now render at 8 times the size inside a node scaled by 1/8, which keeps their size and layout. Their clickable boxes are unchanged.
- **The Meta Quest loading view fills the window (`StudioSceneNavigator`).** Before the headset view opens, the host's `loadingView` sat in a centring wrapper, which shrank a full-width view to its content's width. It now fills the window, as it does over the phone camera; the built-in spinner stays centred.
- **Studio scenes with plane detection set to Automatic or Manual no longer crash on Meta Quest (`StudioARScene`).** Outside a shared session a Quest scene roots in `ViroScene`, but its assets were still wrapped in `ViroARPlane` or `ViroARPlaneSelector`, and the Android bridge casts a plane's scene to `VRTARScene`, so the app crashed with a `ClassCastException` as the scene opened. Under a `ViroScene` root those scenes now render their assets at the scene root, as a scene with plane detection off does. `VRTARPlane` also checks the scene before casting, so a plane under a VR root stays empty instead; that half is in the bridge source and needs `react_viro-release.aar` rebuilt.
- **Studio text on Android asks for the system `sans-serif` font instead of Arial.** Android loads fonts from `/system/fonts` only, which has no Arial, so every Studio text logged "Font [Arial] not found" and fell back to the default family. It renders the same as before; Studio's Arial still needs a bundled font to match on Android.
- **`ViroObjectDetector` mounts on iOS again.** 3.0.2 shipped `VRTObjectDetectorView` and its manager as sources, but not in `ios/dist/lib/libViroReact.a`, the prebuilt archive iOS links, and the podspec keeps every bridge `.mm` out of the compile while that archive exists. The view manager was in no iOS build, so `<ViroObjectDetector />` failed at mount with `View config not found for component VRTObjectDetectorView`, and `@reactvision/react-viro-onnx` found no class to attach its provider to and logged `VRTObjectDetectorView not found`. The two files had never been added to the Xcode target that builds the archive, so the rebuilds since August skipped them. They are in the target now, and the podspec compiles from source every file in its `archive_fallback_sources` list whose class the archive lacks, and excludes it again once a rebuild carries it, so there is neither a missing view nor a duplicate symbol. `scripts/check-ios-bridge.sh` (`npm run check:ios-bridge`, run by `prepare_release.sh` and the test suite) fails when a bridge source is missing from the Xcode target, or a view manager is in neither the archive nor that list. Apps pick this up with a `pod install` and a rebuild.
- **`ViroObjectDetector` degrades when its native view is missing instead of taking the screen down.** It asks `UIManager.hasViewManagerConfig("VRTObjectDetectorView")` once and, when the answer is no, renders nothing, warns once, and fires `onError` with the exported `VIRO_OBJECT_DETECTOR_UNAVAILABLE_ERROR`, so a build with a stale archive gets a message rather than a red box. Its visionOS guard had been pasted into the component's JSDoc example rather than its body and never ran; it does now.
- **A `ViroCamera` mounted between its siblings now becomes the scene's camera (iOS and Android).** On React Native 0.86 the legacy interop holds back a child inserted anywhere but at the end of its parent until that parent next updates, and `ViroScene` asked `VRTCameraModule` for the camera as soon as it mounted. The module's lookup found no view, gave up after a second, and the scene stayed on its default camera until something else updated the camera: a remount through a new `key`, or a conditional camera mid-scene, drew with the wrong projection and `orthographicScale`. `ViroScene` and `ViroARScene` now pass the active camera's tag to the native scene as the `activeCameraTag` prop. The prop change is the parent update the interop was waiting for, so the camera's view is in the tree by the time the scene reads the tag, and a scene keeps the tag and attaches a camera that arrives later still, however deep it sits. A camera's position in its parent no longer matters. `VRTCameraModule.setSceneCamera` and `removeSceneCamera` remain and set the same tag, but `ViroScene` no longer calls them; a camera that stops being active, or unmounts, clears the tag and the scene returns to its default camera. The iOS change is in the bridge source and needs `libViroReact.a` rebuilt.
- **The Meta Quest headset view no longer reopens by itself after the wearer leaves it (`ViroXRSceneNavigator`).** Horizon OS brings an app's 2D panel forward when the wearer goes Home or opens Settings, and VRActivity finishes itself when that happens. The navigator relaunched VR whenever the app became active after more than 1.5 s away, so the headset view came back over Settings within milliseconds, and only the Back button left the app. It now launches VR once, on mount. Re-entry is the wearer's choice: the panel shows an "Enter immersive view" button, and the new `renderQuestPanel(enter)` prop replaces it with the app's own panel. `StudioSceneNavigator` passes `renderQuestPanel` through, and shows the default button without it. `VRQuestNavigatorBridge.isVRActive()` now also goes false when the OS ends VRActivity, not only after `exitVRScene()`.
- **The published package bundles for the web again.** `tsconfig.json` used `"jsx": "react-native"`, which leaves JSX in the emitted `.js`: 105 of 242 files in `dist/` shipped raw JSX, and Vite and webpack do not transform `node_modules`, so 3.0.2 could not be bundled for the web at all. The build now uses the automatic runtime (`"jsx": "react-jsx"`). `ViroAssetSource.web.ts` resolves assets without `react-native/Libraries/Image/AssetSourceResolver`, which react-native-web lacks; it passes the source through as the web components take it, since react-native-web has no `Image.resolveAssetSource` either and calling it threw on the first asset (`ViroARTrackingTargets.createTargets`, for one). Three stale files that shipped untranspiled JSX are gone from `dist/`.
- **`ViroSpatialSound` and `ViroSoundField` no longer crash on visionOS.** Their native views are excluded from the visionOS target, and only `ViroSound` had the guard. All three now warn once and render nothing there.
- **The `frontCameraEnabled` docs say which platform needs `@reactvision/react-viro-face-tracking` (`ViroARSceneNavigator`).** iOS does; Android has front-camera AR in core and does not.
- **The visionOS Expo plugin no longer breaks `patch-package` (`withViroVisionOS`).** It copied its bundled patches into the app's `patches/` under their own file names, which carried the Expo versions of 3.0.0 (`expo-linking` 57.0.7, `expo-modules-core` 57.0.13), and skipped one only when a file with exactly that name existed. An app that already patched those packages at the versions it had installed got a second patch for each. patch-package applies every patch for a package, so the second one failed and the install stopped. The bundled `expo-modules-core` patch was also the old version, whose stub for a missing native module answered `expo-asset`'s `ExpoGo` probe, which put every asset on the Expo Go path: images got `uri: ''` and icon fonts failed to register on iOS. The bundled patches are now the current ones, and the plugin skips any package the app already patches. A patch it copies is named after the installed version.
- **`onCollision` fires against the AR world mesh, and camera recording settles every promise and records audio on iOS.** Both are in virocore 3.0.3 and ship in the rebuilt renderer binaries.

## v3.0.2 — 30 September 2026

### Added

- **Co-location in `StudioSceneNavigator`.** `colocation={{ mode: "host" }}` scans the space and creates a room with a six-character join code, and `colocation={{ mode: "join", code }}` aligns to it. Every device renders the content where the host placed it and shows a marker for each other device. It works on an API key or a first-party session. The navigator gains the `onColocationStateChange`, `onColocationRoom` and `colocationIndicator` props, and its handle gains `leaveColocation()`, `retryColocation()`, `getColocationRoom()` and `finishColocationScan()`. `retryColocation()` starts the current value's session again after it failed or was left; re-rendering with an equal value never restarts a failed session, so an inline `colocation={{ mode: "host" }}` cannot retry in a loop. `StudioColocationIndicator`, `useStudioColocation()` and the `StudioColocationOptions`, `StudioColocationState`, `StudioColocationRoom` and `StudioColocationErrorCode` types are exported from the package root. Removing the prop, calling `leaveColocation()` or unmounting leaves the room. With more than one navigator mounted, `StudioColocationIndicator` and `useStudioColocation()` follow the one running a session, and unmounting another navigator leaves them alone.

  Failures carry a typed code: `PAID_PLAN_REQUIRED`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `RELAY_AT_CAPACITY`, `FRAME_KIND_UNSUPPORTED`, `RESOLVE_NO_MATCH`, `HOST_FAILED`, `NOT_AUTHORIZED`, `SCENE_TOO_LARGE`, `UNAVAILABLE`, `CONNECT_TIMEOUT`, `HOST_TIMEOUT` or `UNKNOWN`. A joiner that has aligned and connected while the host has not placed the scene reports `waiting_for_host`. Once a device has its frame, `connectTimeoutMs` (default 60 s, `0` waits indefinitely) bounds how long a host waits for the channel and a joiner waits to go live: past it the session fails with `CONNECT_TIMEOUT`, or `HOST_TIMEOUT` for a joiner that connected but never received the host's origin. The time a host takes to place the scene is not counted. The plan and membership checks run before the scan or resolve begins, so a refusal arrives before anyone walks the room. The scene stays withheld from the first moment of setup, including while credentials and the relay check are in flight. Room creation after a long scan, and the check of why a live session dropped, use the current sign-in token rather than the one read when the session started. If the relay refuses the host's shared origin, the session stops and reports why (`SCENE_TOO_LARGE`, `UNAVAILABLE` or `UNKNOWN`) instead of writing the origin again on every round trip.

  A scene reached through a NAVIGATION function keeps the navigator's shared session, so it renders in the same shared frame without resolving again. Tap-to-place assets go back to unplaced when a shared session goes live or ends, so a placement never renders in the wrong frame. In plane-mode scenes the built-in indicator shows the join code and asks the host to tap or point at a surface once the room exists. On web, a `colocation` value reports `FRAME_KIND_UNSUPPORTED` and the scene renders alone.
- **A shared session shares scene state (`StudioSceneNavigator`).** Scene variables, Set Visibility state and tap-to-place positions are shared, and the last write wins. The host's state defines a new room, and a device that joins or reconnects takes the room's copy over its own, apart from changes it made while its connection was down. Tap-to-place positions travel in the shared location frame, so a placement made on one device lands in the same spot on every other device.

  While a scene is shared, collision bindings run on one device: the host while it is connected, and otherwise the connected device with the lowest peer id, so they keep running when the host leaves. Each device claims a `peer:<role>:<peerId>` row, which the relay releases when it disconnects, and the device holding that authority removes the rows of devices that left. Image-triggered content is the exception: it sits on each device's own marker and runs its bindings there, and the sounds and animations those bindings cause, with the on_start and on_finish of those animations, play only on the device that saw the contact, so a contact seen by several devices is not heard or played once per device. Gaze and proximity bindings still run on every device against its own camera, and what they change is shared. Physics simulates on each device, so a dynamic body nobody is dragging can come to rest in different places on different devices.
- **Drags are shared in a `StudioSceneNavigator` co-location session.** Dragging an asset claims its `drag:<assetId>` row, writes the position in the location frame at most every 33 ms, and releases the row when the drag ends. The renderer reports no end, so the end is 500 ms without a move. While another device holds an asset it cannot be dragged here, and a dynamic body follows the holder's writes as a kinematic one. A drag elsewhere repaints only the node it moves. The relay releases what a disconnected device held, and image-triggered content keeps its drags on each device.
- **Animation triggers and sounds play on every device in a shared session, and the function behind them runs on one (`StudioSceneNavigator`).** Each device writes its triggers and sound PLAYs and STOPs to its own `evt:<peerId>` row, which keeps its latest 8 events, each numbered by that device. Two devices firing at once never write the same row, and a delta that folds several writes together still fires each event. A reconnecting device removes its previous row, and the room's authority removes the rows of devices that left. A play another device started runs no on_start or on_finish here, so an `x = x + 1` in an animation's on_finish is applied once for the room. A device that joins or reconnects replays nothing, and a remote PLAY is ignored unless the scene's own functions play that clip.
- **A NAVIGATE takes the whole room to the new scene (`StudioSceneNavigator`).** `scene:current` holds the room's scene. A NAVIGATE on any device writes it and every device follows through the navigator, and the devices that follow do not run the new scene's on_load function. The host writes it when the room is created, a device that joins on another scene moves to the room's, and the device that navigated removes the previous scene's `vis:`, `place:` and `drag:` rows. A scene reached this way gets the navigator's placement store and tap-to-place prompt. A session only enters scenes of its own project: a NAVIGATE, or a room scene, that names a scene from another project is not entered, and is reported as a scene that failed to load.
- **Co-location in `StudioSceneNavigator` on Meta Quest.** A Quest host shares a Meta spatial anchor to a fresh group (`metaSpatialAnchorFrameSource(groupId, "create")`) instead of scanning. It creates a `meta_group` room with that group as its `frame_ref`, and the scene sits on the anchor itself: the origin is identity in the shared frame, with no plane to pick. Quest joiners recover the group with `"join"`. Rooms do not cross device families, so a headset given a phone's room, or a phone given a headset's, fails with `FRAME_KIND_UNSUPPORTED` and a message naming the devices that can join it. A headset whose runtime cannot share spatial anchors fails the same way at once, with no retries, and so does a room whose Meta anchor group is not a UUID, before any native call. A shared-frame call that gets no answer within 30 seconds fails the session instead of waiting forever: the native call is queued until the headset has a mixed-reality session, and that session never arrives when the app may not use spatial data. A joiner whose headset never answers is told about joining rather than sharing.

  The built-in co-location indicator is 2D and cannot be seen from inside the headset, so on Quest the head-locked HUD shows a shared session's status and join code in its place. `colocationIndicator={false}` hides it there too, and the HUD drops its plane status line for a shared scene either way.
- **Rooms and replication accept caller headers in place of an API key (`ViroColocationRooms`, `ViroReplicationClient`).** `ViroColocationRoomsConfig.headers` is sent verbatim with `content-type` and, when `projectId` is given, `x-project-id`. `apiKey` and `projectId` are now optional; a call missing one fails locally with the platform's own `MISSING_API_KEY` or `MISSING_PROJECT_ID` code instead of sending the string `undefined`. `ViroReplicationConfig.headers` is a provider called before every connect and reconnect, so a token that refreshed in the meantime reaches the next attempt. A provider that fails backs off on the same schedule as a dropped socket. An `x-rv-client` the provider sets stays in front of the build tag the socket adds, as on the pose channel. A browser still joins through the query string and needs `apiKey`.
- **Rooms carry their project and scene (`ViroColocationRooms`).** `createColocationRoom` takes `sceneId` and sends it as `scene_id`, `ViroColocationRoom` gains `projectId` and `sceneId`, and a failed call reports the HTTP `status` beside `code`. `useViroColocationRoom` passes `headers` and `host.sceneId` through, and `useViroReplicatedState` passes `headers` through.
- **The internal Studio session reaches cloud anchors and the co-location channel (`VRTStudioModule`, iOS and Android).** `rvSetStudioSession` also sets the renderer's session, and clearing it clears both. `rvGetAuthHeaders()` returns the credentials native would send, and `rvSetCloudAnchorProject(projectId)` points the ReactVision cloud anchor provider at a project other than the manifest's. Both are internal and not exported from the package root. `joinColocation` with an empty `apiKey` joins with that session.
- **Screen capture from JS on Meta Quest.** A Quest scene's `sceneNavigator` (from `ViroVRSceneNavigator`, and the `sceneNavigator` / `arSceneNavigator` on a `ViroXRSceneNavigator` ref on Quest) gains `takeScreenshot(fileName, saveToCameraRoll)`, `startVideoRecording(fileName, saveToCameraRoll, onError)` and `stopVideoRecording()`, with `ViroARSceneNavigator`'s arguments and `{ success, url, errorCode }` results, so one scene captures on phones and headsets alike. They go through new `VRModuleOpenXR` methods of the same names, which take the recorder virocore sizes to the eye swapchain and share the AR navigator's watermark, file, gallery and permission handling. The capture is the left eye; passthrough is composited by the OS beneath the app's layer, so a mixed-reality capture holds the virtual content only. Until the XR session has swapchains, and before the VR scene has mounted, they report the new `ViroRecordingErrorConstants.RECORD_ERROR_NOT_READY` (7). Elsewhere — iOS, visionOS, Cardboard, and the generic `ViroSceneNavigator`, which now carries the three names too — they report `RECORD_ERROR_UNSUPPORTED_PLATFORM` (6), the value Android's AR navigator already sent, now named. `ViroCaptureResult` is exported. Studio's TAKE_PHOTO and RECORD_VIDEO functions and the `StudioSceneNavigator` handle's `takeScreenshot` now capture on Quest instead of skipping.

### Changed

- **On Meta Quest, the Studio scene on screen roots in `ViroARScene` while a shared session is set up or shared (`StudioARScene`), and in `ViroScene` otherwise, as before.** The shared frame reaches the OpenXR session only through an AR scene: `VRTVRSceneNavigator` looks for its `VRTARScene` child, and the renderer attaches the session to AR scenes alone. Under `ViroScene` every shared-frame call was refused with "Co-location needs a mixed-reality scene", which is what the 3.0.1 note about AR-rooted scenes describes. Shared content sits in the shared frame rather than on planes, so the AR root changes nothing it renders, and the scene returns to `ViroScene` when the session ends. Scenes left under a push stay in `ViroScene`, and a scene pushed during a session roots in AR from its first render.
- **The "reactvision" provider no longer warns about missing manifest keys while a Studio session is set (`VRTARSceneNavigator`).** On Android it now always pushes its config before hosting, resolving and scanning, with empty strings when the manifest has no key, so the renderer can create the provider on a session set after the scene mounted.
- **A replication socket refused with `auth-revoked` reports "these credentials or this plan can no longer join the room" (`ViroReplicationClient`),** since sessions now take that path as well as keys.
- **`useViroColocationRoom` retries when headers first arrive.** A caller whose `headers` start undefined no longer stays `failed` once they are set; a token refresh still does not restart an in-flight request. `host.name` and `host.sceneId` are sent once, with the frame.
- **Android: an empty `com.reactvision.RVApiKey` or `RVProjectId` in the manifest is treated as absent (`VRTStudioModule`),** matching iOS.
- **A co-location host's Done stays disabled until the scan has 30 keyframes (`StudioSceneNavigator`).** Native's other gates open about 5 s into a scan (12 keyframes on a Pixel 6 Pro), and Pixel maps of 96 and 211 features resolved on no device. When the renderer reports `triangulatedPoints` and `minTriangulatedPoints` in its scan status (new optional `ViroScanStatus` fields), Done also waits for that many points, and the `scanning` state carries them as `points: { count, needed }` for the indicator to show. A renderer that sends neither gates on keyframes as before. `finishColocationScan()` holds to the same gate: it returns `true` when it ended the scan, and `false`, changing nothing, before `canFinish` or outside a scan.
- **A joiner's `resolving` state carries `seen: { matches, needed }` once the space has matched (`StudioColocationState`),** and the built-in indicator shows it, so a joiner can tell a spot that never matches from one that is almost there.
- **Android: the vendored ReactVisionCCA Java (`RVHttpClient`, `RVWebSocket`) is re-synced with ReactVisionCCA.** The frame channel no longer retries a handshake refused with 400 or 403, or a socket closed with `auth-revoked`. A 401 on the first connect is final, but a 401 on a reconnect gets one more attempt, so a token that expired while the app was in the background doesn't end the session. Each reconnect asks native for fresh handshake headers, so a refreshed session token is sent. `RVHttpClient.sendMultipart` gains an overload that carries extra request headers.
- **The `@reactvision/viro-web-renderer` peer range is `^1.0.1`.** The heap, tap and dropout fixes live in its renderer build, not in this package.
- **Native renderer binaries rebuilt on virocore 3.0.2** (`ViroKit`, `viro_renderer-release.aar`): glTF loads no longer copy the parsed model or its images.

### Fixed

- **Leaving a co-location session cancels the native work in progress (`StudioSceneNavigator`, `cancelCloudAnchorOperations`).** `cancelCloudAnchorOperations()` was a no-op on both platforms, so leaving during a scan left it collecting and leaving mid-host let the upload finish. It now cancels the ReactVision provider's pending hosts and resolves, which report the new `ErrorCancelled` state, and closes the scan window. An upload already in flight can still leave an anchor, which expires with its TTL.
- **`performARHitTestWithWorldPoints` works (`ViroARScene`).** The wrapper called the native `performARHitTestWithRay` with an origin and a destination, which takes a single ray, so the call failed on its argument count on every platform. It now calls `performARHitTestWithWorldPoints`, which Android and Quest implement. On iOS the method had the wrong signature and never settled its promise; it now takes the same arguments and resolves with no results, since ViroKit has no origin-to-destination hit test there.
- **`ViroGameLoopUtils` works on iOS.** `setPosition`, `setRotation` and `setScale` sent their vector flattened, as Android expects, but the iOS commands took a single array, so every call failed on iOS: a redbox in debug builds and a likely crash in release. The iOS commands now take the same flattened arguments. This also fixes pan, orbit and fly-to in `useViroMapCamera` on iOS.
- **Web: the Studio scene no longer remounts on every navigator render (`StudioSceneNavigator.web`).** The scene component was a closure built in the render body, so each render handed React a new component type and the whole subtree — every node in the renderer — was torn down and rebuilt. A three-image scene rendered three times on first load and a 29 MB model was fetched twice. It is a module-level component now, fed through `viroAppProps`.
- **Web: asset load failures reach the host.** `onAssetError(asset, error)` on `StudioSceneNavigator` (web); they used to go to `console.error` alone, which no error tracker hooks. `onRendererAbort` reports the terminal case — the renderer's runtime has aborted — and shows `renderError` in the canvas's place.
- **Web: a denied motion permission stops AR from starting with nothing on screen (`ViroARSceneNavigator.web`).** The result was discarded; without an IMU the tracker never leaves initializing. A denial now shows why and does not start the session, and a grant that delivers no events is reported after three seconds. Both reach `onMotionUnavailable`. `renderWhileLimited` still starts regardless.
- **iOS: a conditional child mounted mid-scene no longer crashes on unmount.** On React Native 0.86 the legacy interop queues a child inserted anywhere but the end of its parent until the parent next updates. If the child unmounts first, the queued insert hands the view manager a nil view, and `insertReactSubview` crashed with "object cannot be nil". Viro's views now skip a nil subview. The child still waits for its parent's next update before it appears, so mount conditional children last.
- **iOS: an active `ViroCamera` takes over its scene when it mounts late.** `VRTCameraModule` looked views up in the dictionary the legacy UI block hands out, which never holds interop-mounted views under the new architecture, and it ran before Fabric had mounted a camera nested in a `ViroNode`. The scene kept its default camera and the log showed "Invalid view returned when setting camera". It now uses the view registry and waits up to about a second for the camera to mount, as `VRTARSceneNavigatorModule` does. This is what `useViroMapCamera` needs on iOS.
- **iOS: native module calls wait for their view to mount.** The node, scene, AR scene, scene navigator, controller, sound, video and camera-texture modules looked their view up once through the legacy UI block, so a call made before Fabric had mounted the view failed with "Invalid view returned". They now share the lookup `VRTCameraModule` uses, which waits up to about a second of frames. This covers `applyImpulse`, `getTransformAsync`, `findCollisionsWith*`, the AR hit tests, `project`/`unproject`, `recenterTracking`, `seekToTime` and camera-texture capture. `ViroGameLoopUtils` commands are unchanged: they run every frame and still drop a call for a node that is not there.
- **Remounting a navigator no longer crashes with physics or garbles text (ViroKit, `viro_renderer-release.aar`).** Rebuilt on virocore's teardown fixes: a physics body hidden and removed in the same frame was freed while still in the Bullet world, which crashed on teardown, and on iOS the old view's GL cleanup ran in the new view's context and deleted its glyph atlas.
- **Android: remounting a navigator no longer crashes (`viro_renderer-release.aar`).** Rebuilt on virocore's fix: destroying the old renderer released the process-wide asset manager under the new one, which crashed loading its first shader.
- **Quest: hit tests, screenshots and recordings work, and the laser follows a drag (ViroKit, `viro_renderer-release.aar`).** Rebuilt on virocore's Quest fixes: a hit test from JS crashed on the OpenXR thread, a screenshot aborted on an assertion, every recording after the first came out black, the laser stayed where a drag began, and a drag whose node left the scene crashed.
- **Quest gaze, click haptics and the left-palm menu pinch; iOS AR teardown (ViroKit, `viro_renderer-release.aar`).** Rebuilt on virocore 3.0.2: gaze falls back to the head pose on every Quest without an eye tracker, controllers pulse on click, and the left-palm menu pinch with hand tracking reaches the app as the Menu button does. On iOS a gesture in flight while `ViroARSceneNavigator` unmounts no longer crashes.
- **Web: `StudioSceneNavigator` forwards `onMotionUnavailable` to its AR navigator.** The prop was not on the Studio navigator, so a Studio web host never heard that AR could not start, though the message still showed on screen. It is on both prop types now; on native it is accepted and never called.
- **Web: alpha-blended images no longer write depth (`ViroImage.web`, `ViroAnimatedImage.web`),** so a fully transparent border stops punching a hole in what is drawn behind it.

### Migration

- **No breaking changes.** An existing `ViroColocationRooms` or `ViroReplicationClient` caller that passes `apiKey` and `projectId` behaves as before.
- **The bundled native renderer binaries (`ViroKit`, `viro_renderer-release.aar`) were rebuilt for this release** on virocore 3.0.2 (with `VROReactVisionAuth`) and ReactVisionCCA 1.3.0 (with `RVCCACloudAnchorProvider::Config::authProvider` and `RVCCAColocationSession::Config::headersProvider`). The session path in the bridge and the re-synced Java both depend on them, so a source build must use those versions or newer.

## v3.0.1 — 21 September 2026

### Removed

- **`onCloudAnchorStateChange` on `ViroARSceneNavigator`.** The prop was declared and documented as firing "when a cloud anchor state changes, including progress updates during hosting/resolving operations", and was never wired to anything: no handler on the component, no native event constant on Android or iOS. An app that set it heard nothing, with no error to explain the silence. Found by auditing every declared `on*` callback against what the native side actually emits.

  Nothing is lost. `hostCloudAnchor()` and `resolveCloudAnchor()` already resolve with `state` on the result; `getCloudAnchorStatus()` reports progress while a resolve is in flight, which is what the callback was reaching for and reports considerably more than a state change would; and `rvGetCloudAnchor(anchorId)` returns the current state of an anchor you did not just touch. See the VPS guide.

  `ViroCloudAnchorStateChangeEvent` stays exported and is marked deprecated, so an existing import still compiles. It will go in the next major.

### Fixed

- **Co-location now works on Meta Quest.** `metaSpatialAnchorFrameSource` reported itself supported on a headset and then failed at the last step with *"This navigator does not expose shared frames"*. Everything beneath was finished — the OpenXR session has driven Meta's group sharing since it learned the extension — and nothing forwarded to it. `ViroXRSceneNavigator`'s Quest branch builds its own navigator object, and that object carried `push`, `pop`, `project` and `unproject` and no `rv*` methods at all. The two calls now go through `VRModuleOpenXR` rather than `ARSceneNavigatorModule`, which resolves its view as a `VRTARSceneNavigator` and rejects anything else — VRActivity hosts the VR navigator instead. Verified on a Quest 3: `create` publishes an anchor and `join` recovers the frame. Four renderer fixes land alongside this one; see virocore 3.0.1.

  Co-location on Quest requires a scene rooted in `ViroARScene`. A VR scene has no AR session and therefore no anchor to share, and the call says so rather than failing quietly. See the Quest setup guide (§7d, co-location).

- **The Expo config plugin declares `horizonos.permission.IMPORT_EXPORT_IOT_MAP_DATA`.** Without it the Meta runtime does not refuse the co-location calls — it hides `XR_META_spatial_entity_group_sharing` from `xrEnumerateInstanceExtensionProperties` entirely, so an app sees a headset that appears not to support shared anchors at all. Nothing in the logs points at a permission unless you are reading the runtime's own extension enumeration.

## v3.0.0 — 19 September 2026

### Added

- **Replicated room state**: `useViroReplicatedState` and `ViroReplicationClient`. Ordered, conflict-resolved, authoritative application state for co-located sessions — what moved, who is holding it — on a separate socket from the pose channel and the same room id. Entities are claimed before they are changed, so two people grabbing the same object resolves instead of racing: the first `claim` wins and the second is refused with the current owner attached. `expectVersion` opts a write into optimistic concurrency; unowned entities are last-writer-wins; a peer that disconnects releases whatever it held. A delta whose sequence skips ahead triggers a resync rather than leaving a hole in local state, and a reconnect resumes from the last applied sequence. Optimistic writes are opt-in per call and roll back to the server's value if refused, and a write's own echo never undoes a newer one: the relay broadcasts to the sender too, so at 30 writes a second over a 60 ms round trip a client always has two of its own outstanding when the first comes back. The version and owner the server assigned are adopted, the fields already shown are kept. Without that the object lands where the hand was two writes ago and is pulled forward by the next, which is what makes a fast drag rubber-band on the device doing the dragging.

  Two things worth reading before building on it. **Replicated state is saved, but only by the hosted relay** — it writes a room back to the platform when its last peer leaves and reads that copy back when the room is next opened, so objects left in a work zone are there tomorrow and a deploy mid-session costs a reconnect rather than the room. Entities come back unowned. The LAN reference server saves nothing and keeps rooms in memory for the life of the process. **And rooms are per-instance**: two instances holding the same room would diverge, so replication must not run behind anything that autoscales until room homing exists. Both are covered in the ReactVisionCCA server documentation, and the co-location guide has the details.
- **`<ViroARCloudAnchor>` — co-located AR.** Renders its children in a resolved cloud anchor's *location frame*, which is the shared coordinate frame two devices in the same space can agree on. Mount it with the same `cloudAnchorId` on both devices and a child at `[0, 0, -1]` is the same physical metre on each, with no coordinate maths in app code — previously `resolveCloudAnchor()` returned position/rotation/scale and no scene node, leaving every app to redo the frame arithmetic itself. Fires `onLocalized` once the frame exists, and `onLocalizeError` when localisation fails or times out.
- **Interpolation for co-located motion**: `useViroSmoothedPeers` and `useViroSmoothedEntities`, with the primitives `approachFactor`, `approachVec3` and `approachQuat` underneath. A marker driven straight from `peers` steps once per pose and a replicated object steps once per write; both hooks blend toward the latest value on a frame loop instead. Smoothing is a half-life rather than a per-frame fraction, so it behaves the same on a 90 Hz headset and a 45 Hz phone, and a frame long enough to cover several half-lives snaps rather than gliding in from wherever the room was before the app was backgrounded. Timing comes from the frame callback and never from `timestampMs`, which is the sender's clock. `useViroSmoothedEntities` touches only the fields you name, and only where the value matches the shape you declared, so a score or a step index is never averaged on its way to the screen. A settled list hands back the same references every frame and stops re-rendering. Pass `localPeerId` to `useViroSmoothedEntities` wherever things are dragged: entities this device owns are then passed straight through, since the renderer is already moving that node under the finger every frame and blending it only puts the rendered object behind the hand.
- **Rate-limiting for replicated writes**: `useViroThrottledWrite`, `viroVec3Settled` and `VIRO_REPLICATION_WRITE_INTERVAL_MS`. Drag callbacks arrive at frame rate, far above what the relay accepts, and plain throttling drops the last one so an object settles a frame short of where the hand let go on every other device. This sends on the leading edge, holds anything that arrives inside the interval and sends it on the trailing edge, and flushes on unmount so a scene torn down mid-drag still leaves the object where it was left. The optional deadband compares against the last value actually sent rather than the previous sample, so a slow drag cannot creep any distance at all in sub-threshold steps.
- **Pose publishing helpers**: `poseCsv`, `transformDirection` and `VIRO_POSE_INTERVAL_MS`. `poseCsv` builds the column-major transform `publishColocationPose` expects from a position, a forward and an up, including the negation that makes -Z forward and the fallback for looking straight up or down, where roll is unobservable and the cross product collapses. `transformDirection` applies a location transform's rotation without its translation, which is what a direction needs and a point does not.
- **Location-frame conversion helpers**: `parseLocationTransform`, `locationToWorld`, `worldToLocation`, `invertTransform`. World coordinates are per-session — each AR session picks its origin wherever tracking started — so anything two devices exchange has to travel as location-frame coordinates and be converted on arrival. **Send frame coordinates, never world coordinates.**
- **VPS scan observability**: `getScanStatus()`, `getScanDiagnostics()`, and `getWorldMeshStats()` on the scene's `sceneNavigator`. A scan used to be indistinguishable from a device doing nothing — collection is silent, and the only signal was `finishScan()` succeeding or failing minutes later with one sentence. `getScanStatus()` reports keyframes, viewpoint pairs with baseline and camera spread, each beside the threshold it is judged against and whether it is met, so a UI can show "keyframes 31/40" while someone walks a room. It is cheap enough to poll once a second. `getScanDiagnostics()` returns the measurements behind the last host, pass or fail, and `finishScan()` now attaches them to a failed result as `diagnostics`, so an app can name the number that came up short instead of repeating "insufficient scan quality".
- **`getWorldMeshStats()`** reports whether a world mesh exists yet and how big it is. Poll it: the `onWorldMeshUpdated` prop has never fired — `VROARScene` calls its delegate on every mesh update and neither platform's bridge forwards the call — so until that is wired this getter is the only way to know the mesh is ready to snapshot. `available: false` is an ordinary answer, with `reason` separating "capture is off" from "keep looking around".

- **Quest Store packaging defaults** when `xRMode` includes `"QUEST"`: `reactNativeArchitectures=arm64-v8a` (Quest hardware is 64-bit, the store warns on 32-bit libraries, and dropping the other ABIs roughly halves the APK; opt out with `android.questArm64Only: false`) and a `com.oculus.supportedDevices` manifest entry defaulting to `quest2|questpro|quest3|quest3s` (clears the "Quest 1 is no longer supported" warning; override with `android.questSupportedDevices`).

### Fixed

- **`finishScan()` hosted whatever was in the buffer when no scan had been started, and `snapshotWorldMeshToFile()` failed with one message for six different reasons.** `finishScan()` without a preceding `startScan()` now fails with *"No scan in progress"* rather than silently hosting an unrelated buffer. A failed snapshot names which precondition broke — the AR view is not ready, no scene is mounted, the scene is not a `ViroARScene`, world mesh capture is off, the mesh is still empty, or the cache write failed — instead of "No world mesh available to snapshot" for all six. "Capture is off" and "the mesh has not accumulated yet" call for opposite responses from the caller, and the old message could not tell them apart.

- **Android: a cloud anchor resolve or host issued on a scene's first frame hung forever.** A join flow mounts `<ViroSharedFrame>` or `<ViroARCloudAnchor>` with the id already known, so it resolves on mount, and on Android that reaches the native side before the AR session exists. The renderer dropped the request without answering: the promise never settled, the progress poll had nothing to report, and a second resolve of the same id was refused as already in progress. Fixed in virocore, where requests made before the session exists are queued and run the moment it attaches. On the bridge, a resolve that lands before Fabric has mounted the navigator now says "AR navigator is not mounted yet" instead of "Invalid view type", and `<ViroSharedFrame>` waits one second between attempts instead of spending all three within the same millisecond.
- **Quest builds failed Meta Horizon Store validation on Expo projects.** Two checks the plugin meant to handle never did. The `targetSdkVersion` cap rewrote `app/build.gradle`, but Expo's template resolves targetSdk from `gradle.properties` through `rootProject.ext`, so nothing matched and the APK shipped with targetSdk 36. The GLES `uses-feature` was declared `required="false"`, which the store validator does not count as a graphics API. When `xRMode` includes `"QUEST"`, the plugin now writes `android.targetSdkVersion=34` to `gradle.properties` (only ever lowering it; `android.questTargetSdkVersion` overrides the ceiling) and declares GLES 3.0 as required. Phone-only builds are unchanged.
- **visionOS: the app failed to link on ReactVisionCCA symbols it never referenced.** `VROColocationSession.o` lives in the visionOS renderer archive and `-ObjC` pulls it into every link, so the missing xros slices of ReactVisionCCA broke any visionOS build — co-location or not, and excluding the module did not help. Both slices are built and merged now, so co-location works on visionOS instead of being left out. `VROColocationBridge.h` ships with them; its class was in the binary while the header was not.
- **Viro's `removeFromSuperview` swizzle stripped gesture recognizers and interactions from Apple's own views.** The fix for a Fabric teardown crash was installed on `UIView` and so ran for every view in the host app, clearing `interactions` and recognizers on any view being re-parented — not just Viro's. Apple's frameworks re-parent their own controls and need those to survive it, so an app that used AVKit alongside Viro lost the tap that toggles fullscreen video controls, and `UIImagePickerController` lost its shutter button. Both swizzles now skip classes whose bundle identifier begins with `com.apple.` (cached per class, so the bundle lookup happens once).

- **`ViroController` crashed the app on the first button event (`TypeError: Cannot read property 'props' of undefined`).** Its event handlers were prototype methods handed to the native view unbound; React Native dispatches them detached, so `this` was undefined once a click-type prop was set. They are now arrow class fields like `ViroBase`'s.
- **Quest: `onDrag` followed the idle hand and objects jumped on grab / release when both hands were tracked.** Fixed in virocore (drag ownership per aim ray; grip / A / X / Y / thumbstick sources resolve against their own hand's ray).
- **Quest: clicks on a highlighted button were dropped, and `onClick` (state `Clicked`) rarely fired.** Fixed in virocore (aim lasers no longer hit-testable, click grace and press capture, `Clicked` compared on handler nodes, button edges resolved against the current frame's hit).


- **visionOS in an Expo app.** `withViroVisionOS` now follows the name React Native is installed under: an app that installs `@reactvision/react-native-visionos` through the `react-native` alias — which is what keeps iOS and Android on one copy and one set of pods — gets the visionOS Podfile's `require`, its `config[:reactNativePath]` and the Xcode bundling phase pointed at `react-native` rather than at a scoped directory that does not exist. The one-time setup command is also corrected: the template generates a whole React Native project, and only its `visionos/` folder belongs in an Expo app.

### Changed

- **Peer poses go out at 20 Hz instead of 10**, so `VIRO_POSE_INTERVAL_MS` is now 50. The old rate assumed receivers interpolate, which nothing did until `useViroSmoothedPeers`, and it left a peer marker visibly staler than a replicated object written at 30 Hz on the other socket. An app that publishes on the constant picks this up with no change; one that publishes on its own timer is still free to, since native drops anything faster. **This needs the rebuilt `ReactVisionCCA` prebuilts to take effect**: the rate lives in `RVCCAColocationSession::Config` and JS cannot reach it.
- **`useViroColocation` reads peers every 33 ms rather than every 100.** The poll and pose arrival are unsynchronised, so the poll interval adds half itself as latency on top of the network and reads as a marker trailing the person it marks. A read that finds nothing new does not re-render, so the extra reads cost a native call rather than a pass over every consumer.

### Migration

- No breaking changes for phone builds. If an app also sets `android.targetSdkVersion` or `buildArchs` through `expo-build-properties`, the plugin listed earlier in `plugins` wins on the same `gradle.properties` key, because config-plugin mods run in reverse registration order.
- **The bundled `viro_renderer-release.aar` was rebuilt for this release.** The 2.58.2 back-merge had hit a genuine conflict on it — `release/2.58.2`'s AAR carried the Quest input fixes but predated the OBJ material fix, develop's carried the OBJ fix and not the Quest ones, and neither was a superset. The binaries in this package are built from `main` with both, so nothing here is inert.

## v2.58.1 — 17 August 2026

### Fixed

- **AR session recordings played sideways (iOS and Android).** `video.mp4` carried no rotation on either platform, so players showed the camera sensor's landscape frame however the phone was held — ARKit and ARCore both deliver the captured image in sensor orientation. Both recorders now tag the file for a quarter turn clockwise on playback. Fixed in `@reactvision/virocore` 2.58.1, which this release bundles.
- **AR session recordings were unusable for analysis on iOS: the IMU was in the wrong units.** `session.jsonl` uses one schema for both platforms, but iOS wrote `imu.accel` and `pose.gravity` in G while Android wrote m/s² — the same field meaning two things, off by 9.81×. Anything integrating acceleration was wrong by exactly that factor. iOS now writes m/s². Measured against tinyvio on a real recording, this took tracking from **0% of frames to 96%**.
- **iOS recordings held one more pose line than the video had frames.** ARKit can deliver the same frame twice; the duplicate added a pose line while the muxer dropped its video frame, and since the format pairs the two by array position, every pose after that point described the wrong frame. Duplicates are now dropped whole, and a pose line is only written once its frame has actually reached the encoder, so the pairing survives a dropped frame too. A recording that loses video entirely still keeps its full IMU/pose sidecar.
- **AR session recordings had scrambled colour (Android).** Luma was intact — the video looked sharp and correctly framed — while chroma landed in the wrong bytes, painting large green/magenta blocks over it. The encoder was configured with an *abstract* pixel format (`COLOR_FormatYUV420Flexible`) and fed a tightly-packed planar I420 buffer, but most devices lay that memory out as NV12 semi-planar with a padded row stride. Frames now go through `MediaCodec.getInputImage()` and honour the encoder's real per-plane strides.

  Note this affects `startRecording()` (the offline-analysis session capture), **not** `startVideoRecording()`, which records the rendered screen with audio and was never affected.

### Migration

- **No breaking changes.** Both items are bug fixes.
- iOS `imu.accel`/`pose.gravity` are now m/s² rather than G, matching Android. The recording format only shipped in 2.58.0, so there is effectively no earlier iOS data to reconcile.
- If you have tooling that decodes a recording's `video.mp4` for tracking or measurement, pass ffmpeg `-noautorotate`. The new rotation is container metadata only — the frames stay sensor-native so they keep matching the intrinsics in `session.jsonl` — but ffmpeg applies a display matrix by default, which would rotate the pixels while `ffprobe` still reports the unrotated size those intrinsics assume. Nothing errors; the geometry just comes out wrong. Recordings made before this release carry no matrix, so the flag is a no-op on them. Playback and preview paths want the rotation and need no change.
- Pairs with `@reactvision/virocore` 2.58.1.

## v2.58.0 — 16 August 2026

### Added

- **AR Session Recording** (`ViroARSceneNavigator`). `startRecording(outputDir)`/`stopRecording()`/`getRecordingStatus()` capture a session to local storage — `video.mp4` (the camera passthrough feed) + `session.jsonl` (raw IMU + the platform's own tracked pose as ground truth) — for **offline** analysis/replay via `tinyvio`, not in-app playback. A different feature from `ViroCameraTexture.startRecording()` (camera-feed-only MP4). iOS + Android.

### Fixed

- **The package could crash on first import when bundled with `react-native-web`.** Ten native-only components (`ViroARImageMarker`, `ViroARObjectMarker`, `ViroAnimatedImage`, `ViroCameraTexture`, `ViroController`, `ViroObjectDetector`, `ViroSceneNavigator`, `ViroVRSceneNavigator`, `ViroVirtualButton`, `ViroVirtualJoystick`) called `requireNativeComponent()` at module scope with no `.web.tsx` variant to substitute — and since `dist/index.js` is a single CommonJS barrel that `require()`s every component eagerly, importing *anything* from the package under a web bundle crashed immediately via whichever of the ten loaded first, regardless of which components an app actually used. All ten now have a minimal `.web.tsx` stub (renders `null`, dev-only warning).
- **GLB/glTF models with sparse accessors or non-indexed (draw-arrays) primitives failed to load.** Both are legal per the glTF spec — a sparse-only accessor can leave its buffer view unset, and a primitive can omit `indices` entirely — but the loader rejected both. Fixed in `@reactvision/virocore` 2.58.0 (VIRO-3664).

### Changed

- **Android alert dialogs now follow Material 3** (#508). React Native's `Alert` builds an AppCompat dialog styled by the host activity's theme, and the RN/Expo template parent (`Theme.AppCompat`) renders it as Material 2. `ReactViroPackage` now overlays just `alertDialogTheme` with a Material 3-styled dialog theme (rounded corners, day/night colour sets), re-applied on every host resume so activity recreation keeps it. Only the alert dialog theme attribute is overlaid, so the rest of a host app's theme is untouched. *(Shipped in 2.58.0; documented retroactively.)*
- **`docs/` moved out of the repository.** The package's markdown docs (`AR_SESSION_RECORDING.md`, `ViroObjectDetector.md`, `PLATFORM_EXTENSIONS.md`, `QUEST_SETUP.md`, `ViroCameraTexture.md`) are no longer tracked in this repo or shipped in the npm package — they're maintained privately alongside the workspace for internal/MCP tooling use. Older CHANGELOG entries that reference a `docs/*.md` path describe the state at that release; those files are no longer present in a fresh checkout or install.

### Migration

- **No breaking changes.** Everything in this release is additive or a bug fix.

## v2.57.5 — 26 July 2026

### Added

- **`onGaze` prop for eye-gaze hover on Meta Quest Pro.** New optional event on all Viro nodes (`onGaze?: (isHovering, position, source) => void`) that fires when the node is hovered by the eye-gaze ray specifically, backed by `@reactvision/virocore` 2.57.5's `XR_EXT_eye_gaze_interaction` support. `onHover` still fires for every input source (controllers, hands, eye gaze); `onGaze` is limited to the eye-gaze source, and setting it alone is enough to enable hover on the node. No-op on devices without eye tracking (Quest 2 / 3 / 3S).

### Fixed

- **AR anchor retry no longer crashes when leaving a scene (Android, SIGSEGV).** `VRTNode`'s delayed anchor-retry (a 1s main-thread handler, up to 3×) could fire after its parent AR scene had been torn down, calling `createAnchoredNode()` on a freed native `VROARSceneController` and crashing (`SEGV_MAPERR` in `nativeCreateAnchoredNode`). The retry now bails if the parent scene is gone — checking the scene's teardown flag and zeroed native ref (which covers the dispose-before-flag window) — and `VRTARScene` cancels pending child anchor retries on teardown. `@reactvision/virocore` 2.57.5 adds a matching native null-ref guard as defense-in-depth.
- **Screenshots and video recordings are now reliably written on Android (API 29+).** Media was written with a raw `File` into the public `Pictures/` directory, which fails with `EACCES` under scoped storage — so files silently weren't created, or (with `saveToCameraRoll` off) landed in app-private storage invisible to the gallery while still reporting success. Media now writes to app-specific external storage (always succeeds, no runtime storage permission) and, when `saveToCameraRoll` is set, is published to the device gallery via `MediaStore`. The recording permission gate was corrected to request only what's needed (`RECORD_AUDIO`; `WRITE_EXTERNAL_STORAGE` only on API ≤ 28) and to stop ignoring the grant result.
- **Free-tier watermark is now burned into recorded video on Android.** Screenshots were already watermarked, but video — rendered directly into the encoder's surface — had no per-frame hook, so recordings went out unmarked. The bridge now hands the recorder a watermark bitmap, composited natively per frame by `@reactvision/virocore` 2.57.5, matching iOS and the Android photo path. Gated on free tier like the other paths.
- **`getTransformAsync` / `getBoundingBoxAsync` / `getMorphTargets` no longer redbox or hang when a node isn't ready.** On iOS (`VRTNodeModule`) and Android (`NodeModule`) these logged an error and returned without settling the promise when the view tag wasn't a registered node yet — a normal mount / unmount / hot-reload race (hit, e.g., by `onProximity`) that redboxed in dev and left the awaited promise unsettled (leaked). They now reject with `view_not_ready` so callers can retry or ignore the transient quietly; the Android path also tests the view type before casting (was risking a `ClassCastException`).

## v2.57.4 — 9 July 2026

- Stability improvements

## v2.57.3 — 7 July 2026

### Added

- **Expo SDK 57 / React Native 0.86 support (viro#492).** Widened `peerDependencies` (`expo` to `<58.0.0`, `react-native` to `<0.87.0`) and `engines`, and bumped the build/test toolchain (`expo` 57, `react-native` 0.86, `@react-native/*` 0.86, `@expo/config-plugins` 57). RN 0.86 ships no breaking changes and the Android bridge resolves the host app's RN version dynamically, so no native changes were required.

### Changed

- **`frontCameraEnabled` on iOS now requires the optional [`@reactvision/react-viro-face-tracking`](https://www.npmjs.com/package/@reactvision/react-viro-face-tracking) package.** ARKit exposes the front camera only through `ARFaceTrackingConfiguration` (the TrueDepth API), and Apple's App Store review (Guideline 2.5.1) statically scans the binary for it — so bundling it in core caused *every* app, including rear-camera-only ones (image markers, world tracking), to be flagged for unused TrueDepth code. That path has been extracted from core (companion to `@reactvision/virocore` 2.57.3's provider seam) into a plug-and-play package whose Expo config plugin adds the pod and injects `NSCameraUsageDescription`. Apps that need front-camera face tracking install it and declare TrueDepth to Apple; everyone else ships a TrueDepth-free binary that passes 2.5.1 with no configuration. Without the package, `frontCameraEnabled` is a no-op on iOS (falls through to world tracking). **Android is unchanged** — front-camera AR (ARCore) stays in core, as there's no Play Store TrueDepth restriction. For a selfie *feed* without face tracking, use `ViroCameraTexture` with `cameraPosition="front"` (AVFoundation, no TrueDepth). See `docs/PLATFORM_EXTENSIONS.md`.

### Fixed

- **ViroVideo no longer crashes or freezes around Android lifecycle transitions (viro#478).** With a `ViroVideo` in the scene, a background/foreground transition could crash the app (ExoPlayer listener callbacks reaching freed native memory after the video was torn down) and leaving the screen could freeze/ANR (the GL render thread blocked calling ExoPlayer on the main thread while the main thread waited for the GL thread in `GLSurfaceView.surfaceDestroyed()`). Fixed in `@reactvision/virocore` 2.57.3 via a post-destroy callback guard, a main-thread-refreshed cache for per-frame position/duration, and fire-and-forget play/pause.
- **`ViroARImageMarker` no longer crashes the app when its `target` is registered after the marker mounts.** Registering targets from a React `useEffect` (the common pattern) runs *after* the marker's native view is committed, so `VRTARImageMarker` looked up a target that did not exist yet and threw an `IllegalArgumentException` from inside a Fabric prop update — which is fatal under the New Architecture (bridgeless) and tore down the entire `ReactHost`, terminating the app. The marker no longer throws (matching iOS, which only `RCTLogError`s); instead it registers interest by target name with `ARTrackingTargetsModule`, which now queues waiters for not-yet-registered targets and flushes them when `createTargets(...)` runs. The marker therefore attaches automatically regardless of whether `createTargets` runs before or after it mounts.
- **Removed the non-compliant `libvrapi.so` (viro#491).** v2.57.2 aligned every `PT_LOAD` segment to ≥ 16 KB, but the prebuilt `libvrapi.so` (Meta VrApi / Oculus Mobile SDK) still had a `PT_GNU_RELRO` segment ending on a 4 KB boundary, which the Android 15+ linker rejects (`dlopen … "libvrapi.so" program alignment (4096) cannot be smaller than system page size (16384)`). Because `libviro_renderer.so` listed `libvrapi.so` as a `NEEDED` dependency, it was force-loaded on **every** launch — so the crash affected all Android apps, not just VR. A prebuilt binary's RELRO padding cannot be re-aligned by a field patch, so the fix removes the dependency entirely.

### Deprecated

- **Deprecated the Oculus Mobile SDK (VrApi) path — `ViroPlatform.OVR_MOBILE` / `ViroViewOVR`.** VrApi targets EOL hardware (GearVR / Oculus Go) and was superseded by the OpenXR path (`ViroPlatform.QUEST` / `ViroViewOpenXR`), which covers all current Meta headsets (Quest 1/2/3/Pro). `OVR_MOBILE` and `ViroViewOVR` are now `@Deprecated` and no longer create a native renderer; selecting `OVR_MOBILE` logs a warning. Companion to `@reactvision/virocore` 2.57.3, which drops `libvrapi.so` and the VrApi renderer from the native build.

---

## v2.57.2 — 29 June 2026

### Fixed

- **16 KB page-size alignment completed for all bundled native libraries (Android).** Companion to the renderer fix in `@reactvision/virocore` 2.57.2. v2.57.0 aligned `libopenxr_loader.so`, but the prebuilt `libc++_shared.so` inside the renderer AAR was still 4 KB-aligned (`2**12`) and failed the 16 KB memory-page requirement for Android 15+ / Google Play. The renderer's Android NDK was bumped from r25 to r27 — whose `libc++_shared.so` is 16 KB-aligned — and the prebuilt AARs (`viro_renderer-release.aar`, `react_viro-release.aar`) were regenerated. Every 64-bit (`arm64-v8a`) library now reports ≥ 16 KB segment alignment (16 KB / `2**14` for most libs, 64 KB / `2**16` for `libvrapi` / `libgvr`), verified with Google's `check_elf_alignment.sh` (0 unaligned). This unblocks Google Play / Meta Quest Store submission for 16 KB devices.

---

## v2.57.1 — 27 June 2026

_Not published to npm; these changes shipped in 2.57.2._

### Added

- **Mixed Reality on Meta Quest 3 / 3S.** AR scenes now run through the OpenXR renderer with passthrough, lighting up the standard Viro AR component API on Quest with **no separate API**: pass a `ViroARScene` to `ViroXRSceneNavigator` and the same scene runs on phones (ARCore) and Quest (OpenXR). `onAnchorFound` / `onAnchorUpdated` / `onAnchorRemoved`, `ViroARPlane`, and `ViroARPlaneSelector` all fire from the room's detected floors, walls, ceilings, and tables; passthrough is enabled automatically when an AR scene is mounted. Plane data comes from the Quest **room model** (the spatial-entity scene captured in Space Setup), so it requires `horizonos.permission.USE_ANCHOR_API` and a completed Space Setup on the headset. See `docs/QUEST_SETUP.md` §7b.

- **Object detection on Meta Quest.** `ViroObjectDetector` now runs on Quest 3 / 3S. Because there's no ARCore camera and the passthrough layer isn't app-readable, frames come from the **Meta Passthrough Camera API** (Camera2, Horizon OS v74+). The entire YOLOE/ONNX preprocess → inference → `onDetection` pipeline is reused unchanged; v1 emits `label` + normalized `boundingBox` (no `worldPosition` / `screenBoundingBox` yet — those need camera extrinsics + raycast). Requires `horizonos.permission.HEADSET_CAMERA` (runtime-granted). See `docs/ViroObjectDetector.md`.

- **Passthrough styling API.** `setPassthroughStyle(viewTag, { opacity, edgeColor })` styles the Quest passthrough layer (texture opacity + edge-highlight colour) via `XR_FB_passthrough`'s `xrPassthroughLayerSetStyleFB`. Exported alongside `useVRViewTag()` and the new `ViroPassthroughStyle` type. No-op off-Quest.

### Fixed

- **Passthrough showed a black background on Quest.** Mixed-reality scenes have no skybox or camera quad to fill the view, so the projection layer stayed opaque and hid the passthrough layer beneath it. The OpenXR display now clears transparent (alpha 0) when passthrough is enabled and the projection composition layer is submitted with the source-alpha blend flag, so empty regions reveal the room.

- **`passthroughEnabled` / `handTrackingEnabled` dropped when set before the renderer existed.** On Quest the native renderer is created lazily (deferred to the host Activity's first resume), so an initial `passthroughEnabled` prop set during mount was silently ignored. These values are now cached and re-applied once the renderer initializes — passthrough engages reliably from the first frame.

- **`ViroARPlaneSelector` content rendered in only one eye on Quest.** The selector's plane overlays use a translucent material with `writesToDepthBuffer: false`. On Quest's tiled GPU, rendering many non-depth-writing transparent objects breaks the second (right) eye's entire render — the whole eye goes black/garbage (taking any other scene content, e.g. a model on the selected plane, with it), while the left eye is correct. The overlay material now writes depth **on Quest only** (`writesToDepthBuffer: isQuest`), which renders correctly in both eyes; phone AR keeps `false` for clean coplanar overlay blending and is unchanged. (The underlying engine bug — a non-depth-writing transparent pass breaking stereo at quantity — needs on-device GPU capture and is tracked as a follow-up; see `docs/QUEST_SETUP.md` §7b.)

---

## v2.57.0 — 23 June 2026

### Added

- **`ViroObjectDetector` — on-device object detection.** A new component that runs open-vocabulary [YOLOE](https://docs.ultralytics.com/models/yoloe/) detection through ONNX Runtime, on-device and offline. It runs inside an AR session — sharing the enclosing `ViroARSceneNavigator`'s camera feed — and fires `onDetection` with labels, confidences, and bounding boxes. Each detection also carries a `screenBoundingBox` in density-independent points (dp), aligned to the on-screen camera preview, so boxes drop straight into an absolutely-positioned overlay. iOS and Android reach parity for detection and the 2D overlay (`worldPosition` 3D raycast remains iOS-only for now). Inference is delegated to the companion package **`@reactvision/react-viro-onnx`** (Android uses the NNAPI execution provider with FP16); without the provider the detector emits no detections and fires `onError`. See `docs/ViroObjectDetector.md`.

- **`onDepthReady` event on `ViroARScene`.** Fires once, when AR depth first becomes available, on both iOS and Android. Use it to gate depth-dependent features (occlusion, hit-testing) until the depth subsystem is actually producing data.

- **Expo SDK 56 support.** The config plugin and prebuilt artifacts now build against Expo 56 / React Native's new architecture.

### Improved

- **iOS depth precision.** Depth points are now derived directly from the AR depth map rather than approximated, and the monocular depth model is warmed up ahead of first use — eliminating inaccurate/late depth on the first frames and tightening occlusion and hit-test accuracy on non-LiDAR devices.

### Fixed

- **Layered / stacked GLB animations freezing instead of playing (VIRO-5741).** glTF skeletal clips whose channels mixed STEP and LINEAR interpolation or sat on multiple independent time-grids (common in Blender exports with layered animations) were being dropped or flattened, causing the animation to freeze. Channels are now resampled onto a single common time-grid and merged per joint into one index-aligned keyframe animation, with a per-frame density cap to bound skinning cost on pathological assets. Affected clips now play through fully.

- **16 KB page-size alignment for `libopenxr_loader.so` (Android).** The bundled OpenXR loader library, `libopenxr_loader.so`, previously used 4 KB alignment and failed the 16 KB memory-page requirement for Android 15+ devices, blocking Google Play / Meta Quest Store submission. The loader was updated from 1.1.38 to 1.1.49, which is 16 KB-page aligned. Apps that don't use XR are unaffected.

- **VR controller input** — upgraded the VR event listener path to the new architecture, restoring controller controls in VR.

- **`onDrag` in `StudioSceneNavigator`** — drag events now fire correctly.

- **iOS pod build** — visionOS-only sources are now excluded from the iOS CocoaPods build, fixing compile errors in iOS-only targets.

### Experimental / Preview

- **visionOS renderer.** Initial visionOS support landed: a Metal-based renderer/driver, the React Native bindings, and the renderer bridge. This is a work-in-progress foundation and not yet production-ready.

---

## v2.56.0 — 04 June 2026

### Added

- **Dynamic mesh node** — new `VRODynamicMeshNode` lets vertex buffers be replaced every frame without recreating geometry or its GPU resources. Designed for procedural meshes, external engine output, real-time simulations, and any use case where mesh topology changes at runtime.

- **Virtual game controller** — `ViroVirtualJoystick` and `ViroVirtualButton` are native on-screen controller components for iOS and Android. Input is captured at the native layer and written directly to a thread-safe state registry, bypassing the JS bridge for sub-2 ms input latency. Both components also fire JS callbacks (`onStickChange`, `onPressIn`, `onPressOut`) for UI feedback.

- **PCM audio streaming** — `StreamingAudioManager` enables real-time audio output by pushing raw PCM samples at runtime, without loading a complete audio file. Useful for procedural audio, embedded engine sound output, positional TTS, and physics-driven audio.

- **AR World Mesh — public subscriber API** — `VROARWorldMesh` is now a general-purpose multi-consumer mesh provider. Subscribers receive full mesh geometry (vertices, indices, confidence) and a source tag (`LiDAR`, `Monocular`, or `Plane`). Key improvements include: persistent mesh sourcing from `ARMeshAnchor` (iOS LiDAR), a plane-based fallback for non-LiDAR devices, per-consumer triangle decimation, asynchronous Bullet physics construction to prevent ARKit frame drops, and vertex clustering for gap-free collision meshes.

- **Game loop** — `ViroGameLoop` component and `useGameLoop` / `useFixedUpdate` hooks provide per-frame callbacks with variable dt and optional deterministic fixed-step mode (configurable frequency). `ViroGameLoopUtils` exposes `setPosition`, `setRotation`, and `setScale` for zero-overhead node manipulation from the game loop, bypassing the React reconciler.

- **Selfie camera** — new AR scene that renders the front-facing camera with AR overlay effects.

### Improved

- **Monocular depth pipeline** (iOS) — the depth estimation model has been upgraded to Depth Anything V2 (metric, indoor), which outputs depth in meters and significantly improves occlusion accuracy on non-LiDAR devices. Additional improvements include temporal confidence synthesis, world-mesh fallback via monocular depth, full orientation support, thermal throttling, and per-source occlusion bias. Two new props on `ViroARSceneNavigator` — `monocularDepthScale` and `monocularDepthTargetFPS` — allow runtime calibration and inference rate control.

### Fixed

- **SIGABRT on Android 14+ (API 34)** — `ARUtilsCreateJavaARAnchorFromAnchor` called `NewStringUTF` with a non-Modified-UTF-8 ARCore anchor ID, causing a hard crash on Android 14 and above.

- **Quest Store submission rejected due to forced landscape orientation** — `withViroAndroid.ts` unconditionally set `android:screenOrientation="landscape"` on `MainActivity`, overriding `app.json` orientation for all apps regardless of platform. This caused Quest Store validation failures for apps that did not target Quest. The landscape override is now applied only when `props.android.questAppId` is set.

---

## v2.55.0 — 10 May 2026

> **Install path.** Bare React Native is not tested for this release. It
> should work but will require a substantial amount of manual wiring (the
> `VRActivity` Android Activity, Quest manifest features, package
> registration in `MainApplication.kt`, iOS Podfile entries). For now we
> recommend the **Expo Dev Client**, where the plugin emits all of the
> above automatically. Bare RN support will be revisited in a follow-up
> release.

### Added

- **Meta Horizon OS support**

  VR scenes run natively on Meta Quest 3 / Quest Pro / Quest 2 / Quest 1
  through the new OpenXR backend in `virocore`. Validated end-to-end at 90Hz
  on Quest 3. Includes:

  - **Dual-Activity launcher pattern** — `MainActivity` for the panel,
    `VRActivity` for exclusive VR. The plugin emits `VRActivity.kt`,
    manifest entries, Quest features (`android.hardware.vr.headtracking`,
    `oculus.software.handtracking`, `com.oculus.feature.PASSTHROUGH`) and
    the haptic / hand-tracking permissions automatically when `xRMode`
    includes `"QUEST"` in `app.json`.
  - **Two simultaneous pointers** — right and left controllers / tracked
    hands each render an independent cyan laser, with independent hover and
    click resolution per source.
  - **Touch controllers + hand tracking** — triggers, grips, A/B/X/Y, menu,
    thumbsticks, haptics; `XR_FB_hand_tracking_aim` for fingertip aim;
    pinch-to-click and grip-to-grab per hand.
  - **Passthrough + recenter** — `VRModuleOpenXR.setPassthroughEnabled(viewTag, …)`
    and `recenterTracking(viewTag)` exposed via `NativeModules`.
  - **Full lighting pipeline** — HDR, PBR, bloom, shadows.

- **`ViroXRSceneNavigator`** — cross-reality auto-router

  Mounts `ViroVRSceneNavigator` on Meta Quest, `ViroARSceneNavigator` on
  iOS / non-Quest Android. Accepts a single `initialScene` (used for both
  modes) or per-platform `arInitialScene` / `vrInitialScene`. Forwards
  `ref` to the underlying navigator.

  ```tsx
  import { ViroXRSceneNavigator } from "@reactvision/react-viro";

  <ViroXRSceneNavigator
    arInitialScene={{ scene: MyARScene }}
    vrInitialScene={{ scene: MyVRScene }}
  />
  ```

- **`StudioSceneNavigator`**

  Drop-in component for ReactVision Studio scenes. Fetches scene by UUID via
  `rvGetScene(sceneId)` (auth via Expo plugin's API key) and renders the full
  scene tree: 3D models / images / video / text, scene functions
  (`NAVIGATION` / `ALERT` / `ANIMATION`), collision bindings, animation
  registry, material configs (with `time`, viewport `_rf_vpw`/`_rf_vph`,
  and auto-flagged `requiresCameraTexture` shader uniforms), physics world.

  ```tsx
  import { StudioSceneNavigator } from "@reactvision/react-viro";

  <StudioSceneNavigator sceneId="abc-123-uuid" style={StyleSheet.absoluteFill} />
  ```

  TypeScript schema for the scene response is exported (`StudioSceneResponse`,
  `StudioAsset`, `StudioAnimation`, `StudioSceneFunction`,
  `StudioCollisionBinding`, `StudioSceneMeta`, `StudioProjectMeta`).

  Aligned with the Studio API rename: animation fields are now
  `animation_key` (was `name`), `duration_ms` (was `duration`), `delay_ms`
  (was `delay`).

- **Platform-detection utilities**

  - `isQuest` — `true` on actual Quest hardware. Detection is based on
    `Build.MANUFACTURER` / `BRAND` / `MODEL` via `Platform.constants`
    (covers Oculus and Meta strings), **not** on module presence — so a
    single APK that bundles Quest support does not misidentify regular
    Android phones as Quest.
  - `hasOpenXRSupport` — build-time check for whether the OpenXR native
    module is registered. Useful for in-app diagnostics.

- **Multi-pointer JS hooks**

  - `useAnySourceHover()` — `[hovered, onHover]`. Aggregates per-source
    hover events into a single boolean (`true` while any source is on the
    node). Eliminates spurious enter/exit toggles when a second pointer
    crosses an already-hovered node.
  - `useAnySourcePressed()` — `[pressed, onClickState]`. Aggregates
    per-source `CLICK_DOWN` / `CLICK_UP` into a single boolean (`true`
    while any pointer is holding). Useful for visual feedback during the
    held portion of a click.

  Both hooks deduplicate within the same source so a repeated event
  doesn't re-render. Apps that *do* care which specific pointer fired
  (drag-to-controller, single-handed gestures) can ignore the hooks and
  read `source` directly from the raw callbacks — same as before.

- **Platform guards on `ViroARSceneNavigator` and `ViroVRSceneNavigator`**

  - `ViroARSceneNavigator` no longer attempts to mount the AR view on Meta
    Quest (would have crashed the renderer). Renders a default fallback
    message; override via the new `questFallback?: React.ReactNode` prop
    (pass `null` to render nothing).
  - `ViroVRSceneNavigator` no longer falls through to the deprecated
    Google Cardboard split-screen renderer on regular Android phones.
    Renders a default fallback message; override via the new
    `nonQuestFallback?: React.ReactNode` prop.

  Both guards are pure JS (`isQuest` check at render time); no native
  changes required.

### Fixed

- **AR Image Markers — children pin to screen coordinates after re-detection**
  *(Android, [GitHub #465](https://github.com/ReactVision/viro/issues/465))*

  Models parented to a `ViroARImageMarker` no longer become fixed at screen
  coordinates after the target was lost and re-acquired in v2.54.0. Markers
  re-anchor cleanly to the detected world pose every time, including
  subsequent re-detection.

- **iOS `ViroPortalScene` portal-tree stability**
  *([GitHub #452](https://github.com/ReactVision/viro/issues/452))*

  Continued portal-render-pass hardening on top of the v2.54.0 fix:
  - Portal stencil silhouette no longer drops transparent entry fragments
    before alpha discard runs (`_silhouetteMaterial->setAlphaCutoff(0.0f)`).
  - 360° background inside a portal is no longer overwritten by the AR
    camera background drawn afterwards (depth=0.9999 + depth-write enabled
    on the portal background sphere/cube).
  - The interior of a portal hole no longer reveals the portal interior
    when the user is *outside* a nested exit-frame portal (skip stencil
    DECR for `isExit=true`, use `Equal` stencil function when
    `anyChildIsExit=true`).
  - AR occlusion is disabled inside the portal interior (`recursionLevel > 0`)
    so virtual content is no longer discarded by depth-based occlusion in
    nested portals.

- **16 KB `.so` page alignment for `libvrapi.so`** *(Issue A)*

  The Android 2025 ABI requires all shipped `.so` files to align to 16 KB
  pages. `libvrapi.so` is now repackaged with
  `-Wl,-z,max-page-size=16384`, fixing load failures on devices with the
  new page size.

---

## v2.54.0 — 01 April 2026

### Added

- **Semantic Masking — `semanticMask` prop on `ViroMaterial`** *(Android + iOS)*

  Selectively show or hide a material based on what the AR session classifies each
  pixel as in the real world.  A per-frame 256×144 semantic segmentation image from
  ARCore is used to discard fragments at the GPU level — no CPU readback, no extra
  render pass.

  ```typescript
  ViroMaterials.createMaterials({
    // Only render on pixels classified as sky
    skyOnly: {
      diffuseColor: "#ffffff",
      semanticMask: {
        mode: "showOnly",
        labels: ["sky"],
      },
    },
    // Invisible on people (useful for occlusion)
    hidePeople: {
      diffuseColor: "#00ff00",
      semanticMask: {
        mode: "hide",
        labels: ["person"],
      },
    },
  });
  ```

  **`mode`** controls the discard direction:

  | Mode | Behaviour |
  |------|-----------|
  | `"showOnly"` | Fragment rendered only where the pixel matches a label |
  | `"hide"` | Fragment discarded where the pixel matches a label |
  | `"debug"` | Overrides color: blue = unlabeled, teal→orange gradient = classified pixels |

  **`labels`** — one or more of:
  `"sky"`, `"building"`, `"tree"`, `"road"`, `"sidewalk"`, `"terrain"`,
  `"structure"`, `"object"`, `"vehicle"`, `"person"`, `"water"`

  **iOS setup:** requires the ARCore Semantics pod.  Add `includeSemantics: true` to
  the Expo plugin config in `app.json`.  If `provider: "arcore"` or
  `includeARCore: true` is already set, the pod is included automatically.
  The prop is silently ignored when the session has not yet produced a semantic image.

- **`requestRequiredPermissions(permissions?)` utility**

  Prompts the user for the specified permissions and resolves with their granted
  status.  Pass a `ViroPermission[]` to request only what your feature needs;
  omit it to request all four.

  ```typescript
  import { requestRequiredPermissions } from "@reactvision/react-viro";

  // Camera only
  const { camera } = await requestRequiredPermissions(["camera"]);

  // All four
  const result = await requestRequiredPermissions();
  ```

- **`checkPermissions(permissions?)` utility**

  Non-prompting read of current permission status.  Never shows a system dialog.

  ```typescript
  import { checkPermissions } from "@reactvision/react-viro";

  const { camera, microphone } = await checkPermissions(["camera", "microphone"]);
  if (!camera) {
    // guide user to Settings
  }
  ```

  `ViroPermission` (`"camera" | "microphone" | "storage" | "location"`) is exported
  as a standalone type.  `ViroPermissionsResult` keys are typed `boolean?` — only
  keys for the requested permissions are present in the resolved object.

- **Animated GLB support — skeletal animation, morph targets, and skinning**

  GLB/glTF 2.0 models with embedded animations are now fully supported on both
  platforms.  Three animation systems are covered:

  | System | Description |
  |--------|-------------|
  | Skeletal animation | Bone-driven character and creature rigs |
  | Morph targets | Blend-shape facial animation and shape keys |
  | Skinning | Vertex-weight deformation tied to a skeleton |

  Animations are played via the existing `ViroAnimatedComponent` API — no new props
  required.  Multiple animations embedded in a single GLB file are each exposed as a
  named clip.

- **Expo 54 and Expo 55 support**

  The package peer dependency range and Expo config plugin are updated to support
  both Expo SDK 54 and Expo SDK 55.

### Fixed

- **[Android] `ViroARImageMarker` — `onAnchorFound` never fires**

  The native `ARScene.java` callback path for image anchors was not bridging the
  `onAnchorFound` event to the React Native layer.  The marker component appeared to
  work (the tracked image drove the AR overlay position) but the JS `onAnchorFound`
  handler was never called, making it impossible to react to detection in user code.

- **[Android] App crash on launch on 16 KB page-size devices (Android 15 / 16) — [#429](https://github.com/ReactVision/viro/issues/429)**

  All bundled `.a` static libraries have been recompiled and aligned to 16 KB
  boundaries.  Devices that enforce the new ABI requirement (Android 15 and later)
  were crashing immediately on `System.loadLibrary` because the dynamic linker
  rejected unaligned segments in the `.so` produced from the old `.a` files.

- **[Android] Fatal `SIGSEGV` after returning from background — [#445](https://github.com/ReactVision/viro/issues/445)**

  Three independent bugs combined to produce a guaranteed crash whenever the OS
  reclaimed the OpenGL/EGL context while the app was in the background:

  1. **Background model downloads** — assets that finished downloading while paused
     queued GPU-upload tasks that fired against the destroyed context on resume.
     GPU tasks are now gated on EGL context validity before execution.

  2. **Stale texture IDs** — the AR session retained OpenGL texture handles from the
     destroyed context and attempted to render with them on the next frame.
     Texture handles are now invalidated on context loss and re-created on resume.

  3. **Render-queue shutdown race (VIRO-4537)** — a pre-existing null-ordering bug
     prevented the render queue from being cleanly shut down during `dispose()`,
     leaving a partially torn-down renderer reachable.  The shutdown sequence is now
     ordered correctly.

- **[iOS] Invalid Podfile syntax error on EAS iOS builds — [#441](https://github.com/ReactVision/viro/issues/441)**

  The Expo config plugin (`withViro`) was writing a `pod` directive with a string
  literal in a position that CocoaPods does not accept, producing:

  ```
  Invalid Podfile file: syntax error, unexpected string literal,
  expecting end-of-input
  ```

  The generated Podfile snippet is now syntactically valid in all EAS build
  environments.

- **[Android] Model texture overlays entire screen during video recording**

  `VRODriverOpenGL` maintains a CPU-side cache of the currently-bound OpenGL texture
  per unit and bound shader program.  This cache was shared between the display EGL
  context and the recording EGL context.

  When `VRORecorderEglSurfaceDisplay::bind()` switched to the recording context the
  cache still reflected display-context state.  The recording blit updated the
  cache (RTT texture → unit 0); when `invalidate()` restored the display context the
  cache falsely reported that the RTT texture was still bound, skipped
  `glBindTexture`, and sampled the wrong texture — causing the model's diffuse
  texture to overlay the full display frame.

  The texture binding cache is now invalidated whenever the active EGL surface
  changes.

- **[iOS] `ViroPortalScene` interior content not rendering — [#452](https://github.com/ReactVision/viro/issues/452)**

  Portal interior content (3D objects, `Viro360Image`, etc.) was invisible on iOS
  in v2.53.0 while the portal frame and stencil hole rendered correctly.

  `VRODisplayOpenGLiOS::bind()` was missing two OpenGL state resets that
  `VRORenderTargetOpenGL::bind()` already included:

  - `glStencilMask(0xFF)` before `glClear` — portal rendering leaves the stencil
    write-mask at `0x0F` (lower 4 bits only); without this reset `GL_STENCIL_BUFFER_BIT`
    in `glClear` did not clear the upper bits, leaving stale values that failed the
    stencil test on the following frame and prevented portal contents from drawing.
  - `glStencilFuncSeparate(GL_FRONT_AND_BACK, GL_ALWAYS, 0xFF, 0xFF)` after
    `glClear` — resets the stencil function to always-pass so non-portal geometry
    rendered after the portal pass is not inadvertently clipped.

  Android was unaffected because it uses `VRORenderTargetOpenGL::bind()` directly
  which already contained both resets.

---

## v2.53.0 — 10 March 2026

### Breaking Changes

- **`ViroARSceneNavigator` — `provider` replaces `cloudAnchorProvider` and `geospatialAnchorProvider`**

  The two separate props are merged into a single `provider` prop that controls
  both the cloud anchor and geospatial anchor backends simultaneously.

  **Before:**
  ```tsx
  <ViroARSceneNavigator
    cloudAnchorProvider="reactvision"
    geospatialAnchorProvider="reactvision"
    initialScene={{ scene: MyARScene }}
  />
  ```

  **After:**
  ```tsx
  // provider defaults to "reactvision" — prop can be omitted entirely
  <ViroARSceneNavigator
    initialScene={{ scene: MyARScene }}
  />

  // Or to override:
  <ViroARSceneNavigator
    provider="arcore"
    initialScene={{ scene: MyARScene }}
  />
  ```

  `ViroCloudAnchorProvider` and `ViroGeospatialAnchorProvider` types are now
  deprecated aliases for the new `ViroProvider` type. Remove them from props;
  use `provider` instead. The old types still compile with a deprecation warning
  to ease migration.

- **Expo plugin (`withViro`) — `provider` replaces `cloudAnchorProvider` and `geospatialAnchorProvider`**

  The two separate Expo plugin options are merged into a single `provider` option in
  `app.json`.  The old options are deprecated but still accepted as overrides.

  **Before:**
  ```json
  ["@reactvision/react-viro", {
    "cloudAnchorProvider": "reactvision",
    "geospatialAnchorProvider": "reactvision",
    "rvApiKey": "...",
    "rvProjectId": "..."
  }]
  ```

  **After:**
  ```json
  ["@reactvision/react-viro", {
    "provider": "reactvision",
    "rvApiKey": "...",
    "rvProjectId": "..."
  }]
  ```

  Setting `provider: "arcore"` continues to inject ARCore pods on iOS and force dynamic
  linkage, exactly as `cloudAnchorProvider: "arcore"` did before.
  Setting `provider: "reactvision"` injects location permissions on both platforms
  (previously only triggered when `geospatialAnchorProvider: "reactvision"` was explicit).

- **ViroARPlaneSelector — new architecture (scene-event-driven)**

  The component no longer self-discovers planes through pre-allocated
  `ViroARPlane` detector slots.  You must forward the parent
  `ViroARScene` anchor events to it via a ref:

  ```tsx
  const selectorRef = useRef<ViroARPlaneSelector>(null);

  <ViroARScene
    anchorDetectionTypes={["PlanesHorizontal", "PlanesVertical"]}
    onAnchorFound={(a)   => selectorRef.current?.handleAnchorFound(a)}
    onAnchorUpdated={(a) => selectorRef.current?.handleAnchorUpdated(a)}
    onAnchorRemoved={(a) => a && selectorRef.current?.handleAnchorRemoved(a)}
  >
    <ViroARPlaneSelector ref={selectorRef} alignment="Both" onPlaneSelected={...}>
      <MyContent />
    </ViroARPlaneSelector>
  </ViroARScene>
  ```

  The old self-contained usage (no ref, no anchor wiring) no longer works.

### Added

- **`gpsToArWorld(devicePose, lat, lng, alt)` utility** — converts a GPS coordinate to an
  AR world-space `[x, y, z]` offset from the device's current geospatial pose. Uses
  Mercator projection + compass heading. Available in `@reactvision/react-viro`.
- **`latLngToMercator(lat, lng)` utility** — WGS84 Mercator projection returning metres.
  Building block for `gpsToArWorld` and custom geo math.

- **ReactVision — Cloud Anchor Provider**

  The `"reactvision"` provider routes `hostCloudAnchor` / `resolveCloudAnchor`
  through the ReactVision platform — no Google Cloud configuration or API key
  required.  The existing `hostCloudAnchor`, `resolveCloudAnchor`, and
  `onCloudAnchorStateChange` API is unchanged.

- **ReactVision — Cloud Anchor Management API**

  8 new methods on `arSceneNavigator` for full CRUD and analytics on cloud anchors
  (available when `provider="reactvision"`, the default):

  | Method | Description |
  |--------|-------------|
  | `rvGetCloudAnchor(anchorId)` | Fetch a single anchor record |
  | `rvListCloudAnchors(limit, offset)` | Paginated list of all project anchors |
  | `rvUpdateCloudAnchor(id, name, desc, isPublic)` | Rename / re-describe an anchor |
  | `rvDeleteCloudAnchor(anchorId)` | Permanently delete an anchor and its assets |
  | `rvFindNearbyCloudAnchors(lat, lng, radius, limit)` | GPS proximity search |
  | `rvAttachAssetToCloudAnchor(id, url, size, name, type, userId)` | Attach a hosted file |
  | `rvRemoveAssetFromCloudAnchor(anchorId, assetId)` | Remove an attached asset |
  | `rvTrackCloudAnchorResolution(...)` | Record resolve analytics manually |

  All calls are handled entirely inside the compiled native binary — no
  API keys or endpoint URLs are present in the JS bundle.

- **ReactVision — Geospatial Anchor Provider + Management API**

  GPS-tagged anchors are available through the ReactVision platform.
  5 new management methods on `arSceneNavigator`:

  | Method | Description |
  |--------|-------------|
  | `rvListGeospatialAnchors(limit, offset)` | Paginated list |
  | `rvGetGeospatialAnchor(anchorId)` | Fetch a single geospatial anchor |
  | `rvFindNearbyGeospatialAnchors(lat, lng, radius, limit)` | GPS proximity search |
  | `rvUpdateGeospatialAnchor(id, sceneAssetId, sceneId, name)` | Update metadata |
  | `rvDeleteGeospatialAnchor(anchorId)` | Permanently delete |

- **New `ViroProvider` type**

  Canonical union type `"none" | "arcore" | "reactvision"` exported from the
  package. Replaces the old `ViroCloudAnchorProvider` and `ViroGeospatialAnchorProvider`
  (now deprecated aliases).

- **ViroARPlaneSelector — tap-position object placement**

  Objects placed as `children` of `ViroARPlaneSelector` now appear at the
  exact point the user tapped, not at the plane's geometric centre.

  The world-space tap position from `onClickState` is converted to the
  plane's local coordinate space using the full inverse rotation matrix
  (R = Rx·Ry·Rz, X-Y-Z Euler order as used by `VROMatrix4f`) and clamped
  to the plane surface (Y = 0 in local space).  Children retain their own
  Y offset (`position={[0, 0.5, 0]}` etc.) relative to the tap point.

- **ViroARPlaneSelector — `onPlaneSelected` receives tap position**

  ```ts
  onPlaneSelected?: (plane: ViroPlaneUpdatedMap, tapPosition?: [number, number, number]) => void;
  ```

  `tapPosition` is the world-space ray–surface intersection point.

- **ViroARPlaneSelector — `onPlaneRemoved` prop**

  Called when ARKit/ARCore removes a tracked plane.  Receives the
  `anchorId` string.  Selection is automatically cleared if the removed
  plane was selected.

- **ViroARSceneNavigator — `depthEnabled` prop**

  Activates the depth sensor (LiDAR on supported iOS devices, monocular
  depth estimator as fallback; ARCore Depth API on Android 1.18+) without
  enabling occlusion rendering.  Virtual objects are **not** occluded, but
  depth data becomes available for:
  - `performARHitTest` — returns `DepthPoint` results
  - distance measurement use-cases

  When `occlusionMode="depthBased"` is set at the same time,
  `occlusionMode` takes precedence and full depth-based occlusion is used
  instead.

  ```tsx
  <ViroARSceneNavigator depthEnabled={true} ... />
  ```

  | Platform | Requirement |
  |---|---|
  | iOS | LiDAR device or monocular fallback (all devices) |
  | Android | ARCore Depth API — ARCore 1.18+ |

- **ViroARSceneNavigator — `depthDebugEnabled` prop**

  Debug visualisation of the depth texture over the camera feed.  Colours
  represent depth values: magenta = no data, blue = near, red = far.
  Useful for verifying depth coverage before relying on hit-test results.

  ```tsx
  <ViroARSceneNavigator depthEnabled={true} depthDebugEnabled={true} ... />
  ```

  Default: `false`. Both iOS and Android.

- **ViroARSceneNavigator — `preferMonocularDepth` prop (iOS only)**

  When `true`, forces iOS to use the monocular depth estimator even on
  LiDAR-equipped devices.  Useful for testing depth behaviour on older
  hardware or when LiDAR accuracy is not required and power consumption
  is a concern.

  Default: `false` (LiDAR used when available).

- **ViroARPlaneSelector — `hideOverlayOnSelection` prop**

  Controls whether the plane overlay hides once a plane is selected.
  Default `true` — the overlay disappears after selection so only your
  `children` content remains visible.  Pass `false` to keep the overlay
  visible (e.g. to show the plane boundary while the user repositions
  content).  Unselected planes are always hidden after a selection
  regardless of this prop.

- **ViroARPlaneSelector — `material` prop**

  Pass a `ViroMaterials`-registered material name to customise the plane
  overlay surface.  Defaults to the built-in translucent blue.

- **ViroARPlaneSelector — `handleAnchorRemoved` public method**

  New public instance method matching `handleAnchorFound` /
  `handleAnchorUpdated`.  Removes a plane from the visible set and
  clears selection if needed.

- **ARKit/ARCore plane detection — both orientations enabled by default**

  Previously only horizontal planes were detected unless `anchorDetectionTypes`
  was set explicitly.  The default is now horizontal + vertical at all layers:

  | Layer | File |
  |---|---|
  | C++ default | `VROARScene.h` |
  | iOS native default | `VRTARScene.mm` |
  | JS fallback default | `ViroARScene.tsx` |

- **Shader modifiers — custom `sampler2D` uniforms**

  Shader modifier code can now declare and receive `uniform sampler2D` inputs.
  Previously, sampler declarations in modifiers were silently ignored and the
  GPU always read texture unit 0.  Now each named sampler is assigned its own
  texture unit and bound correctly at draw time.

  ```typescript
  ViroMaterials.createMaterials({
    noisyMetal: {
      lightingModel: "PBR",
      shaderModifiers: {
        surface: {
          uniforms: "uniform sampler2D noise_tex;",
          body: `
            float noise = texture(noise_tex, _surface.diffuse_texcoord * 3.0).r;
            _surface.roughness = mix(0.2, 0.9, noise);
            _surface.metalness = mix(0.4, 1.0, noise);
          `
        }
      },
      materialUniforms: [
        { name: "noise_tex", type: "sampler2D", value: require("./textures/noise.png") }
      ]
    }
  });
  ```

  `ViroShaderUniform.type` now accepts `"sampler2D"` and `value` accepts a
  `require()` image reference.

- **Shader modifiers — runtime texture uniform update**

  `ViroMaterials.updateShaderUniform` now accepts `"sampler2D"` as a type,
  allowing any texture bound to a modifier sampler to be swapped at runtime:

  ```typescript
  ViroMaterials.updateShaderUniform("colorGraded", "lut_tex", "sampler2D",
    isDaytime ? require("./lut_day.png") : require("./lut_night.png"));
  ```

- **Shader modifiers — custom varyings between vertex and fragment stages**

  A new `varyings` field on shader modifier entry points lets vertex-stage
  (Geometry) modifiers pass typed data to fragment-stage (Surface / Fragment)
  modifiers.  Declare the same name in both stages; the engine injects `out` /
  `in` declarations automatically:

  ```typescript
  shaderModifiers: {
    geometry: {
      varyings: ["highp float displacement_amount"],
      uniforms: "uniform float time;",
      body: `
        float wave = sin(_geometry.position.x * 4.0 + time) * 0.1;
        _geometry.position.y += wave;
        displacement_amount = abs(wave) / 0.1;
      `
    },
    surface: {
      varyings: ["highp float displacement_amount"],
      body: `_surface.roughness = mix(0.1, 0.9, displacement_amount);`
    }
  }
  ```

- **Shader modifiers — scene depth buffer access**

  Fragment modifier entry points can set `requiresSceneDepth: true` to receive
  `scene_depth_texture` (sampler2D) and `scene_viewport_size` (vec2) automatically.
  Enables soft particles, contact edge glow, depth-based fog, and intersection
  effects.  On older Adreno/Mali GPUs that cannot sample the depth buffer in-pass,
  the engine automatically inserts a blit to a `GL_R32F` color attachment.

  ```typescript
  fragment: {
    requiresSceneDepth: true,
    body: `
      vec2 screenUV = gl_FragCoord.xy / scene_viewport_size;
      float sceneDepth = texture(scene_depth_texture, screenUV).r;
      float softFactor = clamp(abs(sceneDepth - gl_FragCoord.z) / 0.1, 0.0, 1.0);
      _output_color.a *= softFactor;
    `
  }
  ```

- **Shader modifiers — live AR camera texture access**

  Fragment modifier entry points can set `requiresCameraTexture: true` to
  sample the live AR camera feed on any geometry.  Two uniforms are bound
  automatically: `ar_camera_texture` (the camera feed) and `ar_camera_transform`
  (a `mat3` correcting for device orientation and aspect ratio).  The sampler
  type difference between platforms (`samplerExternalOES` on Android, `sampler2D`
  on iOS) is handled invisibly — developer GLSL is identical on both platforms.

  ```typescript
  surface: {
    requiresCameraTexture: true,
    body: `
      vec2 cameraUV = (ar_camera_transform * vec3(_surface.diffuse_texcoord, 1.0)).xy;
      _surface.diffuse_color = texture(ar_camera_texture, cameraUV);
    `
  }
  ```

  Enables magnifying glass, portal, refraction, warp, and camera-feed-on-geometry
  effects.

- **Shader modifiers — deterministic priority ordering**

  `VROShaderModifier` now has a `priority` field (default 0).  Multiple modifiers
  on the same material are injected in ascending priority order.  Engine-internal
  modifiers (AR shadow, occlusion) use priority -100; user modifiers default to 0;
  debug overlays use 100.  Prevents engine modifiers from interfering with
  user-defined effects regardless of attachment order.

- **Updated `ViroShaderModifier` type**

  ```typescript
  export type ViroShaderModifier = {
    uniforms?: string;
    body?: string;
    varyings?: string[];             // pass typed data from vertex to fragment stage
    requiresSceneDepth?: boolean;    // auto-bind scene_depth_texture + scene_viewport_size
    requiresCameraTexture?: boolean; // auto-bind ar_camera_texture + ar_camera_transform
  };

  export type ViroShaderUniform = {
    name: string;
    type: "float" | "vec2" | "vec3" | "vec4" | "mat4" | "sampler2D";
    value: number | number[] | ReturnType<typeof require>;
  };
  ```

### Fixed

- **GLB/3D models — washed-out / overexposed colours** (`virocore/ViroRenderer/VROMaterialShaderBinding.cpp`, `standard_fsh.glsl`)

  Models loaded from GLB files (and some OBJ/FBX assets) appeared overexposed or had their
  colours washed out.  Root cause: `material_emissive_color` was being added to the fragment
  shader output for every material, including those with no intentional emission.  GLB materials
  often carry a non-zero emission value in their PBR data; added on top of the diffuse+specular
  result it pushed the final colour toward white.  Removed the `material_emissive_color` and
  `material_alpha_cutoff` uniforms from the standard shader binding — these were incorrectly
  applied to all materials instead of only emissive/masked ones.

- **Android — physics body crash on scene close** (`virocore/ViroRenderer/capi/Node_JNI.cpp`)

  Closing a scene that contained physics-enabled nodes crashed with a null
  pointer dereference at `VRONode::setTransformDelegate+56`.  The GL-thread
  lambdas queued by `nativeSetTransformDelegate` and
  `nativeRemoveTransformDelegate` called `node->setTransformDelegate()` without
  first checking whether the `std::weak_ptr<VRONode>` had already expired.
  Added an `if (!node) { return; }` guard in both lambdas so that a node
  destroyed before the lambda runs is silently skipped instead of crashing.

- **Android — New Architecture Metro error** (`viro/android/viro_bridge/…/PerfMonitor.java`)

  "You should not use ReactNativeHost directly in the New Architecture" was
  thrown during dev-menu initialisation.  `PerfMonitor.setView()` called
  `getReactNativeHost().getReactInstanceManager().getDevSupportManager()`,
  which throws under the New Architecture.  Replaced with the New-Arch API:
  `getReactHost().getDevSupportManager()`.

- **iOS — `startVideoRecording` silent failure / `stopVideoRecording` returns `{success: false, errorCode: 0}`** (`virocore/ios/ViroKit/VROViewRecorder.mm`, `VROViewAR.mm`)

  Video recording was completely non-functional after the move to the React
  Native New Architecture.  Several independent bugs combined to produce a
  silent failure with no error callback and an empty URL on stop:

  - `[AVAssetWriter startWriting]` return value was never checked.  A failed
    writer still set `_isRecording = YES`, causing the stop path to hit the
    `kVROViewErrorAlreadyStopped` branch and return `errorCode: 0`.
  - The pixel buffer pool was never validated after `startWriting`.  A nil pool
    produced a null `_videoPixelBuffer` used later without a check.
  - `AVAssetWriter` was created before the video dimensions were validated; a
    zero-size view (not yet laid out) produced an invalid writer.
  - `AVAudioSession` was configured without `mode:AVAudioSessionModeVideoRecording`
    and without `[session setActive:YES]`.  On iOS 17+ ARKit takes control of
    the audio session, silently preventing `AVAudioRecorder` from writing data;
    the resulting empty/unplayable audio file then caused `generateFinalVideoFile`
    to call `handler(NO)` → `completionHandler(NO, nil, nil, kVROViewErrorUnknown)`.
  - `generateFinalVideoFile` hard-failed when the audio file was missing or
    unplayable, with no fallback.

  Fixes applied:
  - Added dimension guard (`kVROViewErrorInitialization`) before writer creation.
  - Added `startWriting` return check with cleanup and `kVROViewErrorInitialization`.
  - Added pixel buffer pool nil check with writer cancellation and error callback.
  - Added nil check for `AVAudioRecorder` after `initWithURL:settings:error:`.
  - Added `-record` return value check with a diagnostic log.
  - Set `mode:AVAudioSessionModeVideoRecording` and `[session setActive:YES]` in
    `VROViewAR` so the audio session is properly activated before recording starts.
  - `generateFinalVideoFile` now falls back to video-only output when the audio
    file is missing or unplayable, instead of failing the entire recording.

- **ViroARPlaneSelector — index-mapping mismatch (root cause of ghost planes)**

  The old implementation pre-allocated 25 `ViroARPlane` slots per alignment
  and mapped them by JS array index.  The C++ constraint matcher assigns
  anchors non-deterministically, so the slot at index `i` did not reliably
  hold the plane `detectedPlanes[i]` referred to.  The rewrite uses one
  `<ViroARPlane anchorId={id}>` per confirmed anchor — no mismatch possible.

- **ViroARPlaneSelector — selected plane disappeared on selection**

  Opacity was computed as `isSelected ? 0 : isVisible ? 1 : 0` — the
  selected plane hid itself immediately after tap.  Fixed to
  `selectedPlaneId === null || isSelected ? 1 : 0`.

- **ViroARPlaneSelector — children duplicated across all plane slots**

  Children were rendered inside every one of the 50 pre-allocated slots.
  Now rendered once, only on the selected plane, wrapped in a `ViroNode`
  at the tap position.

- **ViroARPlaneSelector — `onPlaneDetected` return value ignored**

  Returning `false` from `onPlaneDetected` previously had no effect.
  Now correctly prevents the plane from being added to the visible set.

- **ViroARPlaneSelector — removed planes not cleaned up**

  Disappeared planes were never removed from internal state.  The new
  `handleAnchorRemoved` deletes the entry from the Map and resets
  selection if needed.

- **VROARPlaneAnchor — `hasSignificantChanges` AND→OR threshold logic**

  The previous implementation required *both* the absolute (>1 cm) *and*
  the relative (>5 %) extent thresholds to pass simultaneously.  For large
  planes (floors, walls) the relative check almost never passed once the
  plane was mature, silently dropping most ARKit update notifications.
  Fixed to OR: either threshold alone triggers an update.

- **VROARPlaneAnchor — hard 100 ms update throttle suppressed early detection**

  ARKit sends rapid update bursts in the first seconds of plane detection.
  A fixed 100 ms minimum interval discarded most of them.  Replaced with
  an adaptive throttle: 33 ms (≈30 fps) for the first 20 updates,
  66 ms (≈15 fps) thereafter.

### Changed

- **`createGeospatialAnchor`, `createTerrainAnchor`, `createRooftopAnchor` — supported
  with `provider="reactvision"`.**

  GPS→AR placement uses Mercator projection + compass heading to compute the relative
  AR-frame offset, then creates a native ARKit / ARCore local anchor. No VPS, no ARCore
  Geospatial API, and no ARCore pods are required.

  | Method | ReactVision placement |
  |---|---|
  | `createGeospatialAnchor(lat, lng, alt, quat)` | GPS absolute altitude |
  | `createTerrainAnchor(lat, lng, altAboveTerrain, quat)` | `deviceAlt + altAboveTerrain` |
  | `createRooftopAnchor(lat, lng, altAboveRooftop, quat)` | `deviceAlt + altAboveRooftop` |

  The returned `anchorId` is a native AR anchor tracked by VIO for the session.
  Placement accuracy matches device GPS accuracy (~3–10 m horizontally).

- **ViroARPlaneSelector — `useActualShape` now defaults to `true`**

  Previously the bounding-rect `ViroQuad` fallback was used whenever
  vertices were absent; now the polygon path is always preferred and the
  quad is only used as a fallback before ARKit provides boundary vertices.

### ViroCore Integration

This release integrates the ReactVision native backend into ViroCore:
- Cloud anchor hosting and resolving via the ReactVision platform (Android + iOS)
- Geospatial anchor CRUD, proximity search, and GPS→AR placement
- `ReactVision` provider wired into the AR session layer on both platforms

---

## v2.52.0 - 09 February 2026

### Added
- **Full Shader Support**: Complete implementation of shader modifiers for iOS and Android platforms
- **Shader Overrides**: New `shaderOverrides` prop for real-time shader customization across both platforms
- **Shader Propagation**: Intelligent shader propagation system down the node tree with proper timing
- **Fragment Output Standardization**: Unified fragment shader outputs across platforms
- **Texture Handling in Shaders**: Full texture support in shader overrides
- **Animated Shader Support**: Uniform binding for animated shaders
- **Material Animation Preservation**: Materials with animations are preserved during shader application
- **Lighting Properties in Shaders**: Lighting properties are properly copied and maintained in custom shaders
- **Material Sharing**: Materials now shared efficiently across instances for improved performance
- **Depth-based AR Hit Testing**: Enhanced AR hit test functionality using depth information
- **Monocular Depth Fallback**: Non-LiDAR devices now automatically fallback to monocular depth estimation
- **Throttle Mechanism**: Added performance throttle to prevent system overload

### Fixed
- **iOS Memory Leaks** (Critical): Completely eliminated memory leaks on iOS platform (both viro and virocore)
- **Portal Crashes** (Critical): Fixed crashes when unmounting portals on iOS
- **Material Overflow**: Fixed cloned materials array overflow that caused crashes
- **VRX Asset Loading**: Resolved VRX asset loading issues
- **Monocular Depth Alignment**: Fixed monocular depth frame alignment issues
- **Double Anchor Reference**: Fixed issue with creating duplicate anchor references
- **Gravity Type Crash**: Fixed Android crash caused by incorrect gravity type definition (now correctly typed as 3D vector `[number, number, number]`)
- **hitResultId**: Fixed hitResultId availability issue in AR hit tests
- **Thread Locks**: Refactored implementation to avoid thread locks

### Changed
- **Depth Integration**: Improved depth integration with simplified logic

### Removed
- Debug logs and visualizations from production code
- Spam/noisy logging

### ViroCore Integration
This release includes 21 commits from virocore focused on:
- Native shader support and modifiers
- Memory management improvements
- Depth processing enhancements

## v2.51.0 - 01 February 2026

Previous release baseline for v2.52.0 changes.

## v2.43.6 - 08 October 2025

- **Fixed pod install issues**: Adjusted ViroKit requirements
  - Resolved persisting pod installation failures

## v2.43.5 - 07 October 2025

### iOS Improvements

- **Fixed pod install issues**: Rebuilt ViroCore framework for iOS
  - Resolved pod installation failures
  - Improved compatibility with modern CocoaPods versions
  - Fixed framework architecture issues

### Fabric Architecture Improvements

- **Enhanced Fabric compatibility**: Migrated 30 methods across 8 Java modules to use Fabric's `UIBlock` pattern

  - Fixed `ReactNoCrashBridgeNotAllowedSoftException` errors in production
  - Replaced deprecated `getNativeModule(UIManagerModule.class)` with `UIManagerHelper.getUIManager()`
  - Updated to use `com.facebook.react.fabric.interop.UIBlock` and `UIBlockViewResolver`
  - Modules updated: ARSceneModule, ARSceneNavigatorModule, CameraModule, ControllerModule, NodeModule, SceneModule, SceneNavigatorModule, VRT3DSceneNavigatorModule

- **Improved prop handling**: Added Fabric-aware error recovery system in VRTNodeManager

  - Removed `isAttachedToWindow()` checks that blocked prop updates in Fabric's pre-attachment phase
  - Implemented `safelyApplyProp()` pattern with automatic retry on transient failures
  - Enhanced error logging for better debugging
  - Refactored 28 @ReactProp methods for consistent error handling
  - Reduced boilerplate code by ~250 lines

- **Better resilience**: Automatic prop retry handles GL context initialization timing issues
  - Prevents props from being silently lost during scene transitions
  - Recovers from view state timing issues on low-end devices
  - Improved stability during AR session interruptions

## v2.43.1 - 26 June 2025

- Added support for React Native New Architecture (Fabric)
- Added examples demonstrating how to use ViroReact with automatic architecture detection
- Updated documentation with information about the New Architecture support
- Deprecated legacy architecture support (removed completely)

## v2.42.0 - 7 February 2025

- Compatibility with Expo 52
- Removed Telemetry
- Cleaned codebase

## v2.41.1 - 6 March 2024

- fix(ViroBase): fix onClick not working for &lt;ViroText /&gt; components [`#277`](https://github.com/NativeVision/viro/pull/277)
- fix(react): remove unnecessary debug logging [`#276`](https://github.com/NativeVision/viro/pull/276)
- fix(ViroBase): fix onClick not working for &lt;ViroText /&gt; components (#277) [`#272`](https://github.com/NativeVision/viro/issues/272)

## v2.41.0 - 23 February 2024

- Bump ip from 1.1.8 to 1.1.9 [`#270`](https://github.com/NativeVision/viro/pull/270)
- chore: Update android [`#261`](https://github.com/NativeVision/viro/pull/261)
- chore: release v2.41.0 [`fefff31`](https://github.com/NativeVision/viro/commit/fefff31be858404ef83c81282d2322ff338e8157)

## v2.40.1 - 19 February 2024

- fix: Add import/export of VIRO_VERSION [`#268`](https://github.com/NativeVision/viro/pull/268)
- chore: release v2.40.1 [`44a6900`](https://github.com/NativeVision/viro/commit/44a690053703ae0cfe6aae3b1c2586b18f57e519)

## v2.24.0 - 16 February 2024

- Add Telemetry [`#264`](https://github.com/NativeVision/viro/pull/264)
- fix: fix isARSupportedOnDevice [`#262`](https://github.com/NativeVision/viro/pull/262)

## v2.23.3 - 10 February 2024

- fix: fix isARSupportedOnDevice [`220847d`](https://github.com/NativeVision/viro/commit/220847dcfd15296c4860419f8b388c27e686eb1e)
- chore: version bump 2.23.3 [`31adf38`](https://github.com/NativeVision/viro/commit/31adf38b728de36126c3d9b0a246407fe8753ca6)

## v2.23.2 - 9 February 2024

- Fix screenshot taking and screen recording in AR [`#256`](https://github.com/NativeVision/viro/pull/256)
- docs: update readme installation instructions [`#259`](https://github.com/NativeVision/viro/pull/259)
- feat: added code of conduct [`#255`](https://github.com/NativeVision/viro/pull/255)
- Update ISSUE_TEMPLATE.md [`219fff7`](https://github.com/NativeVision/viro/commit/219fff72d57280d4dc81b40854872d3a33eb8d20)

## v2.23.2-beta - 2 February 2024

- Fix screenshot taking [`844be5a`](https://github.com/NativeVision/viro/commit/844be5a6058494fdecbd4c91a60c847581b49465)

## v2.23.1 - 25 January 2024

## v2.23.1-rc4 - 25 January 2024

- Support kotlin and Expo SDK 50 for Android [`#249`](https://github.com/NativeVision/viro/pull/249)

## v2.23.1-rc1 - 25 January 2024

- Fix Expo plugin issues, dependency issues, and stabilize [`#247`](https://github.com/NativeVision/viro/pull/247)
- v2.23.1-alpha [`#243`](https://github.com/NativeVision/viro/pull/243)
- Update README.md [`#206`](https://github.com/NativeVision/viro/pull/206)
- Bump react-devtools-core from 4.27.7 to 4.28.5 [`#235`](https://github.com/NativeVision/viro/pull/235)
- Bump xml2js and @expo/config-plugins [`#236`](https://github.com/NativeVision/viro/pull/236)
- Bump semver from 5.7.1 to 5.7.2 [`#234`](https://github.com/NativeVision/viro/pull/234)
- Bump @babel/traverse from 7.17.0 to 7.23.2 [`#231`](https://github.com/NativeVision/viro/pull/231)
- Bump hermes-engine and react-native [`#209`](https://github.com/NativeVision/viro/pull/209)
- Fix for 'Tried to register two views with the same name VRTQuad' in ViroSurface [`#180`](https://github.com/NativeVision/viro/pull/180)
- Bump shell-quote and @react-native-community/cli-tools [`#208`](https://github.com/NativeVision/viro/pull/208)
- Bump @sideway/formula from 3.0.0 to 3.0.1 [`#195`](https://github.com/NativeVision/viro/pull/195)
- Bump decode-uri-component from 0.2.0 to 0.2.2 [`#182`](https://github.com/NativeVision/viro/pull/182)
- Bump @xmldom/xmldom from 0.7.5 to 0.7.8 [`#176`](https://github.com/NativeVision/viro/pull/176)
- Bump minimatch from 3.0.4 to 3.1.2 [`#178`](https://github.com/NativeVision/viro/pull/178)
- Bump json5 from 1.0.1 to 1.0.2 [`#191`](https://github.com/NativeVision/viro/pull/191)
- ViroSurface Fix [`#199`](https://github.com/NativeVision/viro/pull/199)
- Bump simple-plist from 1.3.0 to 1.3.1 [`#139`](https://github.com/NativeVision/viro/pull/139)
- Bump async from 2.6.3 to 2.6.4 [`#131`](https://github.com/NativeVision/viro/pull/131)
- Bump plist from 3.0.4 to 3.0.5 [`#115`](https://github.com/NativeVision/viro/pull/115)
- Bump minimist from 1.2.5 to 1.2.6 [`#114`](https://github.com/NativeVision/viro/pull/114)
- Bump ansi-regex from 4.1.0 to 4.1.1 [`#113`](https://github.com/NativeVision/viro/pull/113)
- Update INSTALL_ANDROID.md [`#98`](https://github.com/NativeVision/viro/pull/98)
- Update README.md [`#126`](https://github.com/NativeVision/viro/pull/126)
- Remove unnecessary logging from Viro3DObject [`#132`](https://github.com/NativeVision/viro/pull/132)
- Add VR AndroidManifest injection [`#104`](https://github.com/NativeVision/viro/pull/104)
- Add supporter image for Morrow [`#111`](https://github.com/NativeVision/viro/pull/111)
- Add out-of-the-box expo plugin support [`#88`](https://github.com/NativeVision/viro/pull/88)
- Update INSTALL_IOS.md [`#96`](https://github.com/NativeVision/viro/pull/96)
- Rewrite repo in typescript [`#72`](https://github.com/NativeVision/viro/pull/72)
- Update INSTALL.md [`#80`](https://github.com/NativeVision/viro/pull/80)
- Update README.md [`#85`](https://github.com/NativeVision/viro/pull/85)
- Enable bitcode + chroma threshold [`#78`](https://github.com/NativeVision/viro/pull/78)
- v2.22.0 [`#69`](https://github.com/NativeVision/viro/pull/69)
- Update INSTALL_IOS.md [`#68`](https://github.com/NativeVision/viro/pull/68)
- Update LICENSE [`#67`](https://github.com/NativeVision/viro/pull/67)
- Add out-of-the-box expo plugin support (#88) [`#87`](https://github.com/NativeVision/viro/issues/87)
- Revert "Fix iOS compatibility and ViroVideo (#47)" [`3a4b8e0`](https://github.com/NativeVision/viro/commit/3a4b8e07319fe3ea3f31dd0b77e3b1185fe4fc48)

## v2.21.1 - 8 September 2021

- Fix iOS compatibility and ViroVideo [`#47`](https://github.com/NativeVision/viro/pull/47)

## v2.21.0 - 5 September 2021

- Update package.json [`#46`](https://github.com/NativeVision/viro/pull/46)
- Update [`#42`](https://github.com/NativeVision/viro/pull/42)
- Update INSTALL_ANDROID.md [`#38`](https://github.com/NativeVision/viro/pull/38)
- docs: updates links and also file type change [`#27`](https://github.com/NativeVision/viro/pull/27)
- docs: fixed typo [`#26`](https://github.com/NativeVision/viro/pull/26)
- Updating the discord invite link [`#10`](https://github.com/NativeVision/viro/pull/10)
- Bumping version for release. [`#9`](https://github.com/NativeVision/viro/pull/9)
- Removing references to fbjs. [`#8`](https://github.com/NativeVision/viro/pull/8)
- fix typo in package.json [`#6`](https://github.com/NativeVision/viro/pull/6)
- Adding NPM publish action [`#4`](https://github.com/NativeVision/viro/pull/4)
- - Removed the star from every pod as when doing pod install it drops … [`#1`](https://github.com/NativeVision/viro/pull/1)
- First [`4fb045b`](https://github.com/NativeVision/viro/commit/4fb045b7948533abc8787a10981f74b003a3ea68)
- Remove broken scripts [`2d94c22`](https://github.com/NativeVision/viro/commit/2d94c22e0447a655cffbb3ae415ebc111e4d15bc)
- Updating Readme to give better install instructions and moving examples to their own page(#7) [`bee93cc`](https://github.com/NativeVision/viro/commit/bee93cc7a18666294a14eb13606ef4e2f160202a)

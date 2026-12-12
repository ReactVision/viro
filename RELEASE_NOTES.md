# Release Notes

## v3.5.0

**A UI kit for scenes, sound effects with no audio files, Quest hand outlines and Space Setup, web AR at 60 fps on recent phones, and some forty fixes from device checks on Android, iOS and Quest.**

### UI kit

- **`ViroUI` components:** `ViroUICard`, `ViroUIPanel`, `ViroUIRow`, `ViroUIColumn`, `ViroUISlot`, `ViroUITitle`, `ViroUIText`, `ViroUIButton`, `ViroUIIconButton`, `ViroUIIcon`, `ViroUIImage`, `ViroUIToggle`, `ViroUISlider`, `ViroUIDropdown`, `ViroUIScrollView`, `ViroUIProgressBar`, `ViroUIPressable` and `ViroUILightRig`. Built from viro's own components, so they draw the same on every platform.
- **Textures in code:** `ViroUI.surface(name)` gives 21 PBR surfaces (oak, marble, silver…) and `ViroUI.sky()` a 360 sky, with no image files; plus `roundedRect`, `circle`, `ring`, `flat`, `lit`, `hit` and `pbr` material helpers and a shared `THEME`.
- **17 example scenes** in the repository's `examples/scenes` (not in the npm package), the templates the ViroReact MCP serves.

### New

- **`ViroSynth`:** sound effects made in code. Presets (`tap`, `pop`, `success`, `error`, `whoosh`) or tones with waveform, slide, envelope and delay; iOS, Android, Quest and the web, with no native change.
- **`dragType="ReportOnly"`:** the node stays put and `onDrag` reports where it would go, for scrolls and swipes the scene draws itself; a drag past a small slop is not a click. iOS, Android, Quest and the web.
- **Quest: `handOutline`** on `ViroXRSceneNavigator` and `ViroVRSceneNavigator` draws the wearer's hands as a white outline over virtual content, as Horizon OS does over its panels. Needs passthrough and hand tracking; off by default.
- **Quest: `requestSpaceSetup()`** asks Horizon OS to run Space Setup, so an app with no room model can offer a "Set up my room" button. It resolves `completed`, `failed`, `busy` or `unsupported`, never rejects, and the new planes reach `onAnchorFound` at once.
- **Shaders:** `shaderOverrides` on `ViroBox`, `ViroSphere` and `ViroQuad`; `vec2` uniforms on iOS and Android; `mat4` uniforms on iOS.
- **Web:** `arOptions.maxFrameRate`; `ViroARImageMarker` stands a print in under the virtual camera, so marker scenes preview without a phone.

### Web AR

- **60 fps on a Pixel 6 Pro and an iPhone 15 Pro,** with the renderer's camera-feed and tracking changes and the canvas pixel ratio capped at 2.5 (`webRendererOptions.maxPixelRatio` to change it).
- **The session stops while the page is hidden** and a tap starts it again; a second AR tab no longer hangs on "Starting…".
- **The tracking chip says what to do:** move slowly, point at more detail, more light.

### Fixed

- **Android:**
  - Release builds no longer crash on `ViroGameLoop`'s first frame (R8 removed its callbacks), and build again without the AR `xRMode`.
  - Taps, quick drags and pinches are no longer dropped; leaving a scene with a `ViroGameLoop` no longer crashes.
  - Reopening a scene rebuilds only the materials it uses (88 materials: 0.7 s to 0.1–0.2 s on a Pixel 6 Pro).
  - No more white nodes or flashing polygons while materials register; `materials` reaches a GLB's meshes, and `shaderOverrides` stay on top.
  - `ViroMaterialVideo` works in new-architecture apps; a video plays on `emissionTexture`.
- **iOS:**
  - A material is no longer black in the next AR or 3D session; an image that fails to load no longer crashes.
  - A Viro component mounted before an existing sibling is drawn; Android-style `materialUniforms` no longer crash; the Display FPS HUD is back.
- **Everywhere:**
  - Rows of text glyphs no longer overlap; a tap goes to the node under the finger; `ViroPortal` takes any child as its window; particle explosions draw.
  - `sampler2D` uniform updates reach nodes with `materials` and `shaderOverrides` models.
- **Web:** `shaderOverrides` follow `materials` changes and removal; bitmasks apply to the node only; a flicked body keeps its speed on a slow page.

### Types

- `ViroQuad` `uvCoordinates` is four numbers, `ViroPolygon` `holes` is optional, `ViroGeometry` `triangleIndices` is `number[][]`, and `ViroMaterial` gains `transparencyMode` and `shaderUniforms`.
- `Viro2DPoint`, `Viro3DPoint`, `ViroRotation`, `ViroScale` and `ViroUVCoordinate` are exported.

### Check when upgrading

- **Web: `takeScreenshot` images are smaller** on phones with a pixel ratio above 2.5.
- **Web: `maxFrameRate`, `maxPixelRatio` and the `shaderOverrides` fixes need the matching `@reactvision/viro-web-renderer`;** an older one ignores the first two and falls back for the third.
- **Types: `uvCoordinates={[[0, 0, n, n]]}` no longer type-checks;** write `[0, 0, n, n]`, the form that tiles.

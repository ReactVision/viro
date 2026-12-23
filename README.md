<p align="center" style="background-colour: #CCCCCC;">
  <a href="https://www.reactvision.xyz/">
    <img src="https://avatars.githubusercontent.com/u/74572641?s=200&v=4" alt="ReactVision logo" width="120px" height="120px">
  </a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@reactvision/react-viro">
    <img src="https://img.shields.io/npm/v/@reactvision/react-viro" alt="npm version">
  </a>
  <a href="https://www.npmjs.com/package/@reactvision/react-viro">
    <img src="https://img.shields.io/npm/dm/@reactvision/react-viro?colour=purple" alt="downloads">
  </a>
  <a href="https://discord.gg/A6TaFNqwVc">
    <img src="https://img.shields.io/discord/774471080713781259?label=Discord" alt="Discord">
  </a>
</p>

# ViroReact, By ReactVision

ViroReact is the most widely used open-source library for building Augmented Reality (AR) and Virtual Reality (VR) experiences with React Native. Write your app once in TypeScript and ship it natively across mobile AR and VR headsets — no new engine, no new language, no months of ramp-up.

ViroReact is MIT licensed and free forever.

## Supported Platforms

| Platform             | Support      | Notes |
| -------------------- | ------------ | ----- |
| iOS (ARKit)          | ✅ | Deployment target 15.1 |
| Android (ARCore)     | ✅ | |
| Meta Horizon OS      | ✅ | Quest 2 / Pro / 3 / 3S through OpenXR; mixed reality on Quest 3 / 3S |
| Apple visionOS       | ✅ | `@reactvision/react-native-visionos` 0.88.x alongside `react-native` 0.88; deployment target 26.0 |
| Web (WebGL2 / WASM)  | ✅ | Needs the optional `@reactvision/viro-web-renderer` peer |

On Meta Quest, `StudioSceneNavigator` renders with HDR off, because the HDR composite hides the passthrough layer there. PBR needs HDR, so a material with the `PBR` lighting model, which Studio materials and glTF models use by default, is shaded as `Blinn`: its roughness, metalness and ambient occlusion map have no effect, and a Studio scene looks flatter than it does on a phone.

ViroReact works with both **React Native CLI** and **Expo** projects.

## Installation

```bash
npm install @reactvision/react-viro
```

For Expo projects, the easiest way to start is to clone the official starter kit:

- **Expo + TypeScript starter kit:** <https://github.com/ReactVision/expo-starter-kit-typescript>

For step-by-step setup instructions, including platform-specific permissions and build configuration, see the full installation guide in the docs: <https://viro-community.readme.io/docs/installation-instructions>

### Android release builds (Expo SDK 58)

Expo SDK 58 turns R8 code shrinking on for Android release builds (`android.enableMinifyInReleaseBuilds`). Viro ships the R8 rules its native libraries need, and `@reactvision/react-viro-onnx` 1.0.3 or newer ships the ones ONNX Runtime needs. Before shipping, build a minified release APK and open it on a device: R8 problems show up only there, as a crash at launch or when a feature first runs.

## MCP Server

If you're building AR, VR or XR apps with ViroReact, our MCP server is the fastest way to get moving. Think of it as a living guide to ViroReact, always current, that plugs straight into the tools you already use.

Connect it to Claude, Codex, Cursor or any other coding agent, and your agent instantly understands how to work with ViroReact's cross-platform rendering. No hunting through docs, no guesswork. (Our documentation is still a great companion, but the MCP is the most up to date source there is.)

[MCP Setup Instructions](https://viro-community.readme.io/docs/viroreact-mcp-server)

## Features

ViroReact ships with a complete spatial computing toolkit out of the box — no third-party plugins, no paid add-ons.

**Tracking and anchoring**

- AR plane detection with horizontal and vertical surface anchors
- Image and object recognition triggers
- Cloud Anchors for persistent, multi-user shared AR content _(Platform feature)_
- Geospatial Anchors that pin content to real-world latitude, longitude, and altitude _(Platform feature)_
- Co-location: devices in the same room (up to 16) agreeing on where the scene is, with replicated state on top _(Platform feature)_
- VPS: scan a whole room to define its own persistent coordinate frame, then localise back into it later or from another device, with an optional world mesh for occlusion and physics _(Platform feature)_
- Advanced VPS: continuous localisation against a place's map that improves with every scan, matched on the device or on ReactVision's servers _(Platform feature)_
- World mesh and depth: a mesh of the real surroundings from LiDAR, ARCore depth or monocular depth, fused across frames, for occlusion and physics

**Rendering**

- PBR lighting, HDR environment maps, and real-time shadow casting
- 360° photo and video environments
- Portal rendering for immersive pass-through experiences
- OBJ, GLTF/GLB and VRX (FBX converted to VRX offline) model loading with embedded animations
- Custom procedural geometry and custom GPU shaders

**Interaction and motion**

- Built-in physics engine with dynamic and static bodies, collision callbacks
- Particle system for fire, smoke, rain, snow, confetti, and other effects
- Declarative animation system with sequencing and chaining
- Full input event system: tap, drag, pinch, rotate, fuse, hover

**Audio**

- Spatial audio, 360° sound fields, and positioned 3D audio

## Platform Features

Cloud Anchors, Geospatial Anchors, co-location and Advanced VPS are powered by **ReactVision Platform** — managed cloud infrastructure built directly into ViroReact. Add your `rvApiKey` and `rvProjectId` and the platform handles hosting, resolution, the co-location relay and geospatial infrastructure for you. AI-powered 3D asset creation is part of the same platform, used from Studio or from your backend with a secret key. Co-location needs a paid plan, and so do new Advanced VPS locations, scans, recording uploads and server mode.

You can get a Studio account, which includes Platform access, for free at <https://studio.reactvision.xyz>.

Co-location and Advanced VPS can also run on a user token instead of `rvApiKey`, for an app with its own sign-in. Its backend mints a short-lived token for the signed-in user with a secret key (`POST /functions/v1/app-user-tokens`), and the app passes viro a function that fetches it. viro renews the token before it expires:

```tsx
import { createUserTokenCredentials, useViroColocation } from "@reactvision/react-viro";

// fetchToken calls your backend and returns what app-user-tokens answered.
const credentials = useMemo(() => createUserTokenCredentials({ projectId: PROJECT_ID, fetchToken }), [userId]);

useViroColocation({ roomId, credentials }); // also useViroColocationRoom, useViroReplicatedState
<StudioSceneNavigator sceneId={sceneId} colocation={{ mode: "join", code, credentials }} />
<ViroVPS arSceneNavigator={nav} credentials={credentials} />
```

- Cloud Anchors guide: <https://viro-community.readme.io/docs/cloud-anchors>
- Geospatial Anchors guide: <https://viro-community.readme.io/docs/geospatial>

## Optional Packages

Two capabilities are shipped as separate, opt-in packages rather than in core — install them only if you need them:

- **[`@reactvision/react-viro-onnx`](https://www.npmjs.com/package/@reactvision/react-viro-onnx)** — on-device object detection. It provides the ONNX Runtime inference engine behind `ViroObjectDetector` (model inference, NMS, class-name decoding). Without it, `ViroObjectDetector` returns no detections. Keeping it separate avoids bundling ONNX Runtime (~tens of MB) into apps that don't use detection.

- **[`@reactvision/react-viro-face-tracking`](https://www.npmjs.com/package/@reactvision/react-viro-face-tracking)** — front-camera (ARKit face-tracking) AR. It backs the `frontCameraEnabled` prop on `ViroARSceneNavigator`. On iOS ARKit reaches the front camera only through the **TrueDepth** API, which Apple statically scans for under App Store review Guideline 2.5.1 — so it's kept out of the core binary. Apps that don't use front-camera AR stay TrueDepth-free and pass review with no configuration; install this package (and declare TrueDepth) only when you need it. For a selfie *feed* without face tracking, use `ViroCameraTexture` with `cameraPosition="front"` — that's in core and uses AVFoundation, no TrueDepth.

## Studio

[ReactVision Studio](https://studio.reactvision.xyz) is our browser-based visual scene editor for AR and VR. Build scenes visually in Studio, then embed them inside your own ViroReact app with a single component. Designers and developers can iterate on a scene in Studio and have it update in production without a new app build.

**Build scenes visually**

- **Placement** — drag-and-drop 3D objects, images, video and text into a scene with visual gizmos for position, rotation, and scale. No JSX required to lay out a scene.
- **AI asset generation** — generate 3D models from a text prompt or reference image directly inside the editor, powered by ReactVision Platform.
- **Animations** — author keyframe and property animations step by step, chain them into sequences, and trigger them from interactions or scene events.
- **Physics** — assign dynamic, static, or kinematic bodies to objects, configure mass, friction, and restitution, and wire up collision callbacks. In your app they run on ViroReact's physics engine; the editor preview uses Rapier, so motion can differ.

**Embed Studio scenes in your app**

Drop the `StudioSceneNavigator` component into your ViroReact app, point it at a Studio scene, and your app picks up whatever your team is editing in Studio without a new native build.

**Getting started**

Full walkthrough — including Studio setup, exporting a scene, and wiring `StudioSceneNavigator` into a React Native app — is in our blog: <https://updates.reactvision.xyz/how-to-build-your-first-ar-vr-app-with-studio-and-react-native-f2421ecce9ae>

## Usage data

Each scene navigator sends ReactVision one request every time it mounts, so we can see which platforms, navigators and ViroReact versions are in use. That covers `ViroARSceneNavigator`, `Viro3DSceneNavigator`, `ViroVRSceneNavigator`, `ViroSceneNavigator`, the web AR, 3D and scene navigators, and `ViroXRSceneNavigator`, which counts once whichever navigator it renders. The request is sent in the background after the navigator mounts. It is never retried, and a failure is ignored.

Each request carries:

- a random install id, created on first use and kept in the app's own storage (`NSUserDefaults` on iOS and visionOS, a file in the no-backup directory on Android, `localStorage` on web), and a random id for the request itself
- the app's bundle id or package name, version and build number (on web, the page's hostname)
- the platform, OS version and device model (on web, the OS family and the browser)
- the navigator, the ViroReact and React Native versions, and whether it is a development build
- whether `RVApiKey` is set (never the key itself), and `RVProjectId` when it is set
- a few of the navigator's own settings, such as the anchor provider or the occlusion mode, and never ids, keys, URLs or scene content

A web page served from `localhost`, `127.0.0.1`, `[::1]`, `0.0.0.0` or a `.local` host sends nothing. The iOS privacy manifest declares this data as Device ID, Product Interaction and Other Diagnostic Data, used for analytics, not linked to the user and not used for tracking.

To turn it off, use either of these:

- The Expo plugin option `"telemetry": false`. It writes `ViroTelemetryEnabled` = `false` to Info.plist and the `com.reactvision.ViroTelemetryEnabled` meta-data with the value `false` to AndroidManifest.xml. Without Expo, and in a visionOS app's Info.plist, set those keys yourself.
- `ViroTelemetry.setEnabled(false)` from `@reactvision/react-viro`, called before the first navigator mounts. It works on every platform, web included.

## Documentation

- Full API reference and guides: <https://viro-community.readme.io/docs/overview>
- Getting started tutorial: <https://updates.reactvision.xyz/get-started-with-the-viroreact-and-expo-starter-kit-a9ca88803e5a>

Guides that ship in this repository:

- [`CHANGELOG.md`](./CHANGELOG.md) — what changed, by release

Feature guides for VPS, visionOS, Quest, the web renderer, platform extensions, shaders, object
detection, camera texture and session recording are on the documentation site above.

## Community

Discord is the best place to find the team and other developers building with ViroReact:

<a href="https://discord.gg/A6TaFNqwVc">
  <img src="https://discordapp.com/api/guilds/774471080713781259/widget.png?style=banner2" />
</a>

## Enterprise Support and Partners

For teams adopting XR at scale, the ReactVision team works directly with you on architecture, migrations from 8th Wall or Unity, performance audits, and shipping production experiences. <https://reactvision.xyz/contact>

For independent agencies and consultants vetted by the ReactVision team: <https://reactvision.xyz/partners>

## Supporters

A huge thank you to everyone who supports ongoing development by sponsoring us on GitHub: <https://github.com/sponsors/ReactVision>

- [Device Cloud](https://devicecloud.dev/)
- [Looking Glass](http://looking-glass.space)
- [@lentesta](https://github.com/lentesta)

## Powered by

[![JetBrains logo](https://resources.jetbrains.com/storage/products/company/brand/logos/jetbrains.svg)](https://jb.gg/OpenSource)

JetBrains supports ViroReact development through their [Open Source program](https://jb.gg/OpenSource).

## Find Out More

- Website: <https://reactvision.xyz>
- ViroReact: <https://reactvision.xyz/viro-react>
- ReactVision Studio: <https://studio.reactvision.xyz>
- Blog: <https://updates.reactvision.xyz>

## A little history…

ViroReact was originally developed by Viro Media and open-sourced in 2019. In late 2020, the Viro Community formed to maintain and modernise the project, keeping it compatible with current React Native versions. In January 2025, Morrow Digital acquired the project to invest in its future, and in late 2025 ReactVision was spun out as an independent company with a full-time team building the next generation of XR tooling.

---

MIT licensed. © ReactVision, Inc.

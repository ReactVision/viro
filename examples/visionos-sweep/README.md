# visionOS component sweep (M6)

`ViroVisionOSSweep.tsx` is the sweep scene for the M6 component verification, with five pages:
primitives, content, motion, lighting and input.

## Assets it expects

Committed under `assets/`:

| Path | Used by | Note |
|---|---|---|
| `assets/shiba.glb` | page 2 | GLB or GLTF only; `VROFBXLoader` is excluded from the visionOS target |
| `assets/env.hdr` | page 4 | equirectangular HDR for `ViroLightingEnvironment` |
| `assets/particle.png` | page 3 | any small texture; `ViroParticleEmitter.image` is required |
| `assets/button.png` | page 5 | any small texture |

## Backgrounds

The portal background API is implemented in virocore, so `ViroSkyBox` and `Viro360Image` link and
render. They are not in this scene yet and can be added.

`Viro360Video` still does not work, for the unrelated reason that `VROVideoTextureiOS` is not in
the visionOS target.

## The feature toggles

The panel has HDR, PBR, bloom, shadows and MSAA buttons, but they have no effect on visionOS:
`ViroXRSceneNavigator` does not forward these props there, and the renderer bridge reads its
configuration from environment variables. For cost attribution when per-pass GPU counters are
unavailable (as in the Simulator), relaunch with `VIRO_DISABLE_HDR`, `VIRO_DISABLE_BLOOM`,
`VIRO_DISABLE_SHADOWS`, `VIRO_DISABLE_PBR` or `VIRO_MINIMAL_RENDER` set and take the difference in
GPU total. MSAA is always off.

## Reading the results

Record four things per component, not one: **renders / correct in stereo / correct at depth /
frame cost**. Only the first is established in the Simulator, and it is the weakest of the four.

Page 5 is expected to respond: a pinch on hardware should raise the tap counter, so a tap that does
not register is a finding. The Simulator has no hand tracking, so the counter stays at 0 there and
page 5 can only be judged on a device.

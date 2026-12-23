# Example scenes

Templates and samples built with viro's UI kit (`ViroUICard`, `ViroUIText`, `ViroUIButton` and the rest, from `components/UI`). A template shows one capability and is a small base to build on; a sample is a finished experience. `STYLE.md` is the house style every one follows.

Each file is one scene with a default export, written for `ViroARSceneNavigator` (vr-room for `ViroVRSceneNavigator`, or `ViroXRSceneNavigator` on Meta Quest). Models, pictures and the video come from reactviro-mcp's free asset pack: a header line `Copy from list_assets: <ids>` names them, and the scene requires each from `./assets/...`. They are not shipped here, and this folder is left out of the npm package (`!examples/scenes` in `package.json`'s `files`). Textures, skies and particle sprites are drawn in code by the UI kit (`ViroUI.surface()`, `ViroUI.sky()`, `ViroUI.sprite()`).

reactviro-mcp serves these through `list_examples` and `get_example` and checks each in Viro Live (`npm run vendor:examples`, then `npm run test:examples`, in that repo). `viro-recipes-app` runs them on a device.

# Installation instructions

Requires React Native 0.88 and Expo SDK 58, with the New Architecture (Fabric). This is a breaking change from the React Native 0.86 / Expo SDK 57 releases, which are no longer supported. Apple Vision Pro apps use `@reactvision/react-native-visionos` 0.88.x alongside `react-native` 0.88; a `visionos/` folder generated for 0.86 has to be regenerated. The recommended path is Expo (Dev Client) with the `@reactvision/react-viro` config plugin, which does the native wiring below for you.

If you are starting a new project, please consider using our [Expo + TypeScript starter kit](https://github.com/ReactVision/expo-starter-kit-typescript) as a basis for your app.

The steps below are for manually installing and linking the library to an existing React Native project. We do not yet support auto-linking.

## Install

#### NPM

```console
$ npm install --save @reactvision/react-viro
```

#### Yarn

```console
$ yarn add @reactvision/react-viro
```

## » [General Instructions](https://viro-community.readme.io/docs/installation-instructions#installation-instructions)

## OS Linking (You _must_ do this - we do not support auto-linking)

If you're unsure which file to edit or where to put the lines, follow the step-by-step [guide for React Native without Expo](https://viro-community.readme.io/docs/integrating-viroreact-with-react-native-no-expo).

## » [iOS linking](https://viro-community.readme.io/docs/integrating-viroreact-with-react-native-no-expo#ios-linking-you-must-do-this---we-do-not-yet-support-auto-linking)

## » [Android linking](https://viro-community.readme.io/docs/integrating-viroreact-with-react-native-no-expo#android-linking-you-must-do-this---we-do-not-yet-support-auto-linking)

## Expo Plugin

## » [General Instructions](https://viro-community.readme.io/docs/integrating-with-expo#installation-instructions)

## » [Android Options](https://viro-community.readme.io/docs/integrating-with-expo#android-options)

## » [iOS Options](https://viro-community.readme.io/docs/integrating-with-expo#ios-options)

## » [Running your Expo app](https://viro-community.readme.io/docs/integrating-with-expo#running-your-expo-app)

## Examples

Current example scenes (3.5.0+) are in [`examples/scenes`](../examples/scenes) in this repository (not in the npm package). The AR, VR and tutorial links below are older and target a version of Viro from before ReactVision took over the project.

## » [AR](https://viro-community.readme.io/docs/examples#ar-examples)

## » [VR](https://viro-community.readme.io/docs/examples#vr-examples)

## » [Tutorials](https://viro-community.readme.io/docs/examples#tutorials)

# **Troubleshooting**

- **It doesn't work on my iOS simulator!**

  Apps using Viro build and run in the iOS Simulator, but ARKit has no simulator support, so an AR scene needs a device.

  See [running-on-device](https://reactnative.dev/docs/running-on-device) in the official react-native docs.

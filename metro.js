// The app's half of the config plugin's `renderer` option:
//
//   const { getDefaultConfig } = require("expo/metro-config");
//   const { withViroRenderer } = require("@reactvision/react-viro/metro");
//   module.exports = withViroRenderer(getDefaultConfig(__dirname));
//
// With `renderer: "eskiu"` in the app config, imports of @reactvision/react-viro come from the
// Eskiu package on iOS, Android and visionOS. With the default renderer, and on the web, nothing
// changes. The option is read from the app config, so the JavaScript and the native code agree.
const path = require("path");

const VIRO_PACKAGE = "@reactvision/react-viro";
const ESKIU_PACKAGE = "@eskiu/react-native-viro";

function rendererOf(projectRoot) {
  const { getConfig } = require(require.resolve("expo/config", { paths: [projectRoot] }));
  const { exp } = getConfig(projectRoot, { skipSDKVersionRequirement: true });
  const entry = (exp.plugins ?? []).find((p) => Array.isArray(p) && p[0] === VIRO_PACKAGE);
  return entry?.[1]?.renderer ?? "virocore";
}

function withViroRenderer(config) {
  const projectRoot = config.projectRoot ?? process.cwd();
  if (rendererOf(projectRoot) !== "eskiu") return config;

  const previous = config.resolver?.resolveRequest;
  return {
    ...config,
    resolver: {
      ...config.resolver,
      resolveRequest: (context, moduleName, platform) => {
        const resolve = previous ?? context.resolveRequest;
        const isViro = moduleName === VIRO_PACKAGE || moduleName.startsWith(VIRO_PACKAGE + "/");
        if (!isViro || platform === "web") return resolve(context, moduleName, platform);
        // From the app's folder: a library that imports Viro cannot see the Eskiu package itself.
        return resolve(
          { ...context, originModulePath: path.join(projectRoot, "package.json") },
          ESKIU_PACKAGE + moduleName.slice(VIRO_PACKAGE.length),
          platform
        );
      },
    },
  };
}

module.exports = { withViroRenderer };

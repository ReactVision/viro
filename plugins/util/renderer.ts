import * as fs from "fs";
import * as path from "path";
import type { ConfigPlugin } from "@expo/config-plugins";
import type { ViroConfigurationOptions } from "../withViro";

/** The package with the Eskiu engine: ViroReact's API, native code and config plugin. */
export const ESKIU_PACKAGE = "@eskiu/react-native-viro";

/** What an app's metro.config.js requires, so that its JavaScript follows the `renderer` option. */
const METRO_HELPER = "@reactvision/react-viro/metro";

export type ViroRenderer = "virocore" | "eskiu";

/** The `renderer` option, checked: a typo must not quietly build the default. */
export function resolveRenderer(options: ViroConfigurationOptions): ViroRenderer {
  const renderer = options.renderer ?? "virocore";
  if (renderer !== "virocore" && renderer !== "eskiu") {
    throw new Error(
      `@reactvision/react-viro: unknown renderer "${renderer}". Use "virocore" (the default) or "eskiu".`
    );
  }
  return renderer;
}

/**
 * The Eskiu package's config plugin, which takes the same options as this one. Throws when the
 * app could not work: without the package there is no engine, and without the Metro helper the
 * native code would be Eskiu's and the JavaScript virocore's.
 */
export function loadEskiuPlugin(projectRoot: string): ConfigPlugin<ViroConfigurationOptions> {
  let pluginPath: string;
  try {
    pluginPath = require.resolve(`${ESKIU_PACKAGE}/app.plugin.js`, { paths: [projectRoot] });
  } catch {
    throw new Error(
      `@reactvision/react-viro: renderer "eskiu" needs the ${ESKIU_PACKAGE} package. Install it and run prebuild again.`
    );
  }

  const metroConfig = ["metro.config.js", "metro.config.cjs", "metro.config.ts"]
    .map((name) => path.join(projectRoot, name))
    .find((file) => fs.existsSync(file));
  if (!metroConfig || !fs.readFileSync(metroConfig, "utf8").includes(METRO_HELPER)) {
    throw new Error(
      `@reactvision/react-viro: renderer "eskiu" needs this in metro.config.js:\n\n` +
        `  const { withViroRenderer } = require("${METRO_HELPER}");\n` +
        `  module.exports = withViroRenderer(config);\n`
    );
  }

  return require(pluginPath);
}

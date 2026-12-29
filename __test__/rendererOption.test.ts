import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import withViro from "../plugins/withViro";
import { loadEskiuPlugin, resolveRenderer } from "../plugins/util/renderer";

const { withViroRenderer } = require("../metro");

const USES_HELPER = 'require("@reactvision/react-viro/metro")';

/** An app folder with the given files, and a stand-in for expo/config that reads app.json. */
function app(files: Record<string, string>): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "viro-renderer-")));
  const all: Record<string, string> = {
    "node_modules/expo/config.js":
      'exports.getConfig = (root) => ({ exp: require(root + "/app.json") });',
    ...files,
  };
  for (const [name, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  return root;
}

const plugins = (options: object) =>
  JSON.stringify({ plugins: [["@reactvision/react-viro", options]] });

const ESKIU = {
  "node_modules/@eskiu/react-native-viro/app.plugin.js":
    "module.exports = (config, options) => ({ ...config, eskiu: options });",
};

describe("renderer option", () => {
  it("is virocore unless asked for", () => {
    expect(resolveRenderer({})).toBe("virocore");
    expect(resolveRenderer({ renderer: "eskiu" })).toBe("eskiu");
    expect(() => resolveRenderer({ renderer: "eskui" as any })).toThrow(/unknown renderer/);
  });

  it("hands the app over to the Eskiu package's plugin, with the same options", () => {
    const root = app({ ...ESKIU, "metro.config.js": USES_HELPER });
    const options = { renderer: "eskiu" as const, rvApiKey: "key" };
    const config: any = withViro(
      { name: "app", slug: "app", _internal: { projectRoot: root } } as any,
      options
    );
    expect(config.eskiu).toEqual(options);
    expect(config.mods).toBeUndefined();
  });

  it("says what is missing", () => {
    expect(() => loadEskiuPlugin(app({ "metro.config.js": USES_HELPER }))).toThrow(/Install it/);
    expect(() => loadEskiuPlugin(app(ESKIU))).toThrow(/metro\.config\.js/);
    expect(() => loadEskiuPlugin(app({ ...ESKIU, "metro.config.js": "" }))).toThrow(
      /metro\.config\.js/
    );
  });
});

describe("withViroRenderer", () => {
  const resolved = (config: any, name: string, platform: string) => {
    const resolveRequest = jest.fn((context: any, module: string) => ({ context, module }));
    const context = { originModulePath: "/lib/index.js", resolveRequest };
    return config.resolver.resolveRequest(context, name, platform);
  };

  it("leaves the config alone with the default renderer", () => {
    const config = { projectRoot: app({ "app.json": plugins({}) }), resolver: {} };
    expect(withViroRenderer(config)).toBe(config);
  });

  it("takes Viro from the Eskiu package on native, subpaths included", () => {
    const root = app({ "app.json": plugins({ renderer: "eskiu" }) });
    const config = withViroRenderer({ projectRoot: root, resolver: {} });
    const main = resolved(config, "@reactvision/react-viro", "ios");
    expect(main.module).toBe("@eskiu/react-native-viro");
    expect(main.context.originModulePath).toBe(path.join(root, "package.json"));
    expect(resolved(config, "@reactvision/react-viro/dist/components/X", "android").module).toBe(
      "@eskiu/react-native-viro/dist/components/X"
    );
    expect(resolved(config, "@reactvision/react-viro", "web").module).toBe(
      "@reactvision/react-viro"
    );
    expect(resolved(config, "@reactvision/react-viro-onnx", "ios").module).toBe(
      "@reactvision/react-viro-onnx"
    );
  });

  it("keeps the app's own resolver", () => {
    const own = jest.fn((_context: any, module: string) => module);
    const root = app({ "app.json": plugins({ renderer: "eskiu" }) });
    const config = withViroRenderer({ projectRoot: root, resolver: { resolveRequest: own } });
    expect(resolved(config, "@reactvision/react-viro", "ios")).toBe("@eskiu/react-native-viro");
    expect(resolved(config, "react", "ios")).toBe("react");
  });
});

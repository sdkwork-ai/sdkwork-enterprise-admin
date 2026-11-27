import { build } from "esbuild";
import { pathToFileURL } from "node:url";

const modules = new Map();

export function loadTypeScriptModule(filePath) {
  const url = pathToFileURL(filePath).href;
  let pending = modules.get(url);
  if (!pending) {
    pending = build({
      entryPoints: [filePath],
      bundle: true,
      format: "esm",
      platform: "node",
      target: "node24",
      write: false,
      logLevel: "silent",
    }).then((result) => {
      const source = result.outputFiles[0]?.text;
      if (!source) {
        throw new Error(`esbuild produced no module for ${filePath}`);
      }
      return import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}#${encodeURIComponent(url)}`);
    });
    modules.set(url, pending);
  }
  return pending;
}

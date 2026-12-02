// Bundles the server and the workspace packages it uses into dist/server.mjs, so the Docker
// image needs no node_modules.
import { build } from "esbuild";

await build({
  entryPoints: { server: "src/index.ts" },
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: true,
  legalComments: "none",
  // Optional native addon of pg that Kindwall doesn't use.
  external: ["pg-native"],
  // Some dependencies are CommonJS and call require() at runtime.
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  logLevel: "info",
});

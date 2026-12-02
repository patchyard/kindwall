// Bundles the embed script into one small, dependency-free file: dist/embed.js.
import { context, build } from "esbuild";
import { readFileSync, statSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8"));

const options = {
  entryPoints: ["src/embed.ts"],
  outfile: "dist/embed.js",
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2020",
  legalComments: "none",
  banner: {
    js: `/*! Kindwall embed ${version} | Apache-2.0 | https://github.com/patchyard/kindwall */`,
  },
  logLevel: "info",
};

if (process.argv.includes("--watch")) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
  const kb = (statSync(options.outfile).size / 1024).toFixed(1);
  console.info(`embed.js: ${kb} KB`);
}

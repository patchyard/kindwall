#!/usr/bin/env node
// Keeps Kindwall's version identical everywhere it's written down: every workspace
// package.json and the VERSION constant the server reports at /api/health.
//
//   node tools/set-version.mjs 0.2.0           write 0.2.0 everywhere
//   node tools/set-version.mjs --check 0.2.0   exit 1 unless everything already says 0.2.0
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const VERSION_FILE = "apps/server/src/version.ts";
const VERSION_LINE = /export const VERSION = "([^"]*)";/;

const args = process.argv.slice(2);
const checkOnly = args[0] === "--check";
const version = checkOnly ? args[1] : args[0];
if (!version || !SEMVER.test(version)) {
  console.error("Usage: node tools/set-version.mjs [--check] <major.minor.patch>");
  process.exit(2);
}

/** The root manifest plus one per folder in each workspace directory. */
function manifests() {
  const found = ["package.json"];
  for (const dir of ["apps", "packages", "tests"]) {
    const full = path.join(root, dir);
    if (!existsSync(full)) continue;
    for (const entry of readdirSync(full, { withFileTypes: true })) {
      const manifest = path.join(dir, entry.name, "package.json");
      if (entry.isDirectory() && existsSync(path.join(root, manifest))) found.push(manifest);
    }
  }
  return found;
}

const mismatches = [];

for (const file of manifests()) {
  const full = path.join(root, file);
  const pkg = JSON.parse(readFileSync(full, "utf8"));
  if (pkg.version === version) continue;
  if (checkOnly) {
    mismatches.push(`${file}: ${pkg.version ?? "(none)"}`);
  } else {
    pkg.version = version;
    writeFileSync(full, `${JSON.stringify(pkg, null, 2)}\n`);
    console.info(`${file} → ${version}`);
  }
}

const versionPath = path.join(root, VERSION_FILE);
const source = existsSync(versionPath) ? readFileSync(versionPath, "utf8") : "";
const current = VERSION_LINE.exec(source)?.[1];
if (current === undefined) {
  console.error(`${VERSION_FILE} must contain: export const VERSION = "<version>";`);
  process.exit(1);
}
if (current !== version) {
  if (checkOnly) {
    mismatches.push(`${VERSION_FILE}: ${current}`);
  } else {
    writeFileSync(
      versionPath,
      source.replace(VERSION_LINE, `export const VERSION = "${version}";`),
    );
    console.info(`${VERSION_FILE} → ${version}`);
  }
}

if (checkOnly) {
  if (mismatches.length) {
    console.error(`Not everything says ${version}:\n  ${mismatches.join("\n  ")}`);
    console.error(`Run: node tools/set-version.mjs ${version}`);
    process.exit(1);
  }
  console.info(`Everything says ${version}.`);
}

// Runs the built server for the browser tests, on a database that's emptied first.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";

const root = path.resolve(import.meta.dirname, "../..");
const port = process.env.E2E_PORT ?? "4310";
const url = new URL(
  process.env.KINDWALL_E2E_DATABASE_URL ??
    "postgres://kindwall:kindwall@localhost:54330/kindwall_e2e",
);

const built = {
  server: path.join(root, "apps/server/dist/server.mjs"),
  dashboard: path.join(root, "apps/dashboard/dist"),
  widget: path.join(root, "packages/widget/dist"),
};
for (const file of [
  built.server,
  path.join(built.dashboard, "index.html"),
  path.join(built.widget, "embed.js"),
]) {
  if (!existsSync(file)) {
    console.error(`${path.relative(root, file)} is missing. Run \`pnpm build\` first.`);
    process.exit(1);
  }
}

const name = url.pathname.slice(1);
if (!/^\w+$/.test(name)) throw new Error(`Unexpected database name "${name}"`);
const admin = new pg.Client({
  connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).href,
});
await admin.connect();
await admin.query(`drop database if exists "${name}" with (force)`);
await admin.query(`create database "${name}"`);
await admin.end();

const server = spawn(process.execPath, ["--enable-source-maps", built.server], {
  stdio: "inherit",
  env: {
    PATH: process.env.PATH,
    NODE_ENV: "production",
    HOST: "127.0.0.1",
    PORT: port,
    APP_URL: `http://127.0.0.1:${port}`,
    APP_SECRET: "only-for-browser-tests-and-at-least-32-characters",
    DATABASE_URL: url.href,
    DATA_DIR: mkdtempSync(path.join(tmpdir(), "kindwall-e2e-")),
    STORAGE_DRIVER: process.env.E2E_STORAGE_DRIVER ?? "local",
    DASHBOARD_DIR: built.dashboard,
    WIDGET_DIR: built.widget,
    MIGRATIONS_DIR: path.join(root, "packages/database/migrations"),
    MIGRATE_ON_START: "true",
    // The server's own tests cover the minimum time on the form.
    MIN_FORM_SECONDS: "0",
    LOG_LEVEL: "warn",
  },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));

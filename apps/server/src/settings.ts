import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { readConfig, type ResolvedConfig } from "@kindwall/config";

/** The validated configuration plus everything derived from it. */
export interface Settings extends ResolvedConfig {
  /** Signs collection form tokens. */
  secret: string;
  /** APP_URL without a trailing slash, e.g. https://kindwall.example.com */
  appUrl: string;
  appOrigin: string;
  secureCookies: boolean;
  dashboardDir: string;
  widgetDir: string;
  migrationsDir: string;
  storageDir: string;
}

// src/ when running with tsx, dist/ when bundled: both sit one level below apps/server.
const repoRoot = path.resolve(import.meta.dirname, "../../..");

export function loadSettings(env: Record<string, string | undefined> = process.env): Settings {
  const config = readConfig(env);
  const url = new URL(config.APP_URL);
  const dataDir = path.resolve(config.DATA_DIR);
  return {
    ...config,
    secret: config.APP_SECRET ?? readOrCreateSecret(dataDir),
    appUrl: url.href.replace(/\/+$/, ""),
    appOrigin: url.origin,
    secureCookies: url.protocol === "https:",
    dashboardDir: path.resolve(config.DASHBOARD_DIR ?? path.join(repoRoot, "apps/dashboard/dist")),
    widgetDir: path.resolve(config.WIDGET_DIR ?? path.join(repoRoot, "packages/widget/dist")),
    migrationsDir: path.resolve(
      config.MIGRATIONS_DIR ?? path.join(repoRoot, "packages/database/migrations"),
    ),
    storageDir: path.resolve(config.STORAGE_LOCAL_DIR ?? path.join(dataDir, "uploads")),
  };
}

/**
 * Without APP_SECRET, Kindwall makes one on first start and keeps it in DATA_DIR/secret, so
 * `docker compose up` works with no setup and form tokens survive restarts.
 */
function readOrCreateSecret(dataDir: string): string {
  const file = path.join(dataDir, "secret");
  if (existsSync(file)) {
    const saved = readFileSync(file, "utf8").trim();
    if (saved.length >= 32) return saved;
  }
  mkdirSync(dataDir, { recursive: true });
  const secret = randomBytes(48).toString("base64url");
  writeFileSync(file, `${secret}\n`, { mode: 0o600 });
  console.info(`Generated a secret and saved it to ${file}. Back up DATA_DIR.`);
  return secret;
}

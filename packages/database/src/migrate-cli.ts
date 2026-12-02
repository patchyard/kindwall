// `pnpm db:migrate`: applies migrations to DATABASE_URL (from the environment or the root .env).
import { existsSync } from "node:fs";
import path from "node:path";
import { applyMigrations, openDatabase } from "./index";

const rootEnv = path.resolve(import.meta.dirname, "../../../.env");
if (!process.env.DATABASE_URL && existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL (or create .env from .env.example) first.");
  process.exit(1);
}

const database = openDatabase(url, { maxConnections: 1 });
try {
  await applyMigrations(database.db, process.env.MIGRATIONS_DIR || undefined);
  console.info("Database is up to date.");
} finally {
  await database.close();
}

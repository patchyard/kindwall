import path from "node:path";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "./schema";

export * from "./schema";

export type Db = NodePgDatabase<typeof schema>;

export interface Database {
  db: Db;
  pool: pg.Pool;
  close(): Promise<void>;
}

/** Opens a connection pool. One per process; tests open their own. */
export function openDatabase(url: string, options: { maxConnections?: number } = {}): Database {
  const pool = new pg.Pool({ connectionString: url, max: options.maxConnections ?? 10 });
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
}

/** The SQL migrations shipped with this package. Bundles and images pass their own path. */
export const defaultMigrationsDir = path.resolve(import.meta.dirname, "../migrations");

/** Applies any migrations that haven't run yet. Safe to call on every start. */
export async function applyMigrations(db: Db, folder: string = defaultMigrationsDir) {
  await migrate(db, { migrationsFolder: folder });
}

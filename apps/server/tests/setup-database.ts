import { sql } from "drizzle-orm";
import { applyMigrations, openDatabase } from "@kindwall/database";
import { TEST_DATABASE_URL } from "./database-url";

/** Starts every test run from an empty, fully migrated database. */
export default async function setup() {
  const database = openDatabase(TEST_DATABASE_URL, { maxConnections: 1 });
  try {
    await database.db.execute(sql.raw("drop schema if exists drizzle cascade"));
    await database.db.execute(sql.raw("drop schema if exists public cascade"));
    await database.db.execute(sql.raw("create schema public"));
    await applyMigrations(database.db);
  } finally {
    await database.close();
  }
}

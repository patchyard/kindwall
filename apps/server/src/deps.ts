import { lookup } from "node:dns/promises";
import { openDatabase, type Database, type Db } from "@kindwall/database";
import { openFileStore, type FileStore } from "./files/store";
import { Jobs } from "./lib/jobs";
import { openMailer, type Mailer } from "./mail";
import type { Settings } from "./settings";

/** Everything the routes need from the outside world, so tests can swap any of it. */
export interface Deps {
  settings: Settings;
  db: Db;
  files: FileStore;
  mail: Mailer;
  /** Outgoing HTTP, used for webhooks. */
  fetch: typeof fetch;
  /** Resolves a host name to IP addresses, for the webhook address check. */
  lookup: (host: string) => Promise<string[]>;
  jobs: Jobs;
  now: () => number;
}

export interface DepsOverrides {
  database?: Database;
  files?: FileStore;
  mail?: Mailer;
  fetch?: typeof fetch;
  lookup?: (host: string) => Promise<string[]>;
  now?: () => number;
  onJobError?: (label: string, error: unknown) => void;
}

export function createDeps(settings: Settings, overrides: DepsOverrides = {}) {
  const database = overrides.database ?? openDatabase(settings.DATABASE_URL);
  const deps: Deps = {
    settings,
    db: database.db,
    files: overrides.files ?? openFileStore(settings, database.db),
    mail: overrides.mail ?? openMailer(settings),
    fetch: overrides.fetch ?? fetch,
    lookup:
      overrides.lookup ??
      (async (host) => (await lookup(host, { all: true })).map((entry) => entry.address)),
    jobs: new Jobs(
      overrides.onJobError ??
        ((label, error) => console.error(`Background job "${label}" failed:`, error)),
    ),
    now: overrides.now ?? Date.now,
  };
  return {
    deps,
    async close() {
      await deps.jobs.idle();
      await database.close();
    },
  };
}

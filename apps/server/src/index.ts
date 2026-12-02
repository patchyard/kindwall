import { ConfigError } from "@kindwall/config";
import { applyMigrations } from "@kindwall/database";
import { buildApp } from "./app";
import { createDeps } from "./deps";
import { DEMO_EMAIL, DEMO_PASSWORD, seedDemo } from "./seed";
import { loadSettings, type Settings } from "./settings";
import { VERSION } from "./version";

let settings: Settings;
try {
  settings = loadSettings();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

const { deps, close } = createDeps(settings);

if (settings.MIGRATE_ON_START) {
  console.info("Updating the database…");
  await applyMigrations(deps.db, settings.migrationsDir);
}
if (settings.SEED_DEMO_DATA && (await seedDemo(deps))) {
  console.info(`Demo data added. Sign in as ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}
try {
  await deps.files.check();
} catch (error) {
  console.error(`Can't use file storage (${deps.files.driver}): ${(error as Error).message}`);
  process.exit(1);
}

const app = await buildApp(deps, {
  logger: {
    level: settings.LOG_LEVEL,
    redact: ["req.headers.cookie", "req.headers.authorization"],
  },
});

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    if (stopping) return;
    stopping = true;
    await app.close();
    await close();
    process.exit(0);
  });
}

await app.listen({ host: settings.HOST, port: settings.PORT });
console.info(`Kindwall ${VERSION} is running at ${settings.appUrl}`);

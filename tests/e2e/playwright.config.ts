import { defineConfig } from "@playwright/test";

/**
 * Browser tests against the production build. By default they start their own server on an
 * empty database (see serve.mjs); E2E_BASE_URL points them at one that's already running.
 */
const port = Number(process.env.E2E_PORT ?? 4310);
const target = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "specs",
  outputDir: "results",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["html", { outputFolder: "report", open: "never" }]]
    : [["list"]],
  use: {
    baseURL: target ?? `http://127.0.0.1:${port}`,
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // A fake camera, so recording can be tested on machines without one.
    launchOptions: {
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
    },
  },
  webServer: target
    ? undefined
    : {
        command: "node serve.mjs",
        url: `http://127.0.0.1:${port}/api/health`,
        env: { E2E_PORT: String(port) },
        timeout: 60_000,
        stdout: "pipe",
        stderr: "pipe",
      },
});

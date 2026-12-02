import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance } from "fastify";
import type { Deps } from "./deps";

/**
 * Serves the built dashboard (which also renders /c/… and /w/…) and the embed script. In
 * development Vite serves the dashboard instead, and these are skipped if not built.
 */
export async function serveStatic(app: FastifyInstance, deps: Deps) {
  const { dashboardDir, widgetDir, isProduction } = deps.settings;
  const hasDashboard = existsSync(path.join(dashboardDir, "index.html"));

  if (hasDashboard) {
    await app.register(fastifyStatic, {
      root: dashboardDir,
      index: false,
      cacheControl: false,
      setHeaders(reply, file) {
        const name = path.basename(file);
        reply.header(
          "Cache-Control",
          // Vite puts a content hash in every file name under assets/, so they never change.
          file.includes(`${path.sep}assets${path.sep}`)
            ? "public, max-age=31536000, immutable"
            : // The page itself must always be checked, or an upgrade leaves people on old code.
              name === "index.html"
              ? "no-cache"
              : "public, max-age=3600",
        );
      },
    });
    app.get("/", (_request, reply) => reply.sendFile("index.html"));
  }

  const embedFile = path.join(widgetDir, "embed.js");
  let cached: string | null = null;
  app.get("/embed.js", async (_request, reply) => {
    reply
      .type("text/javascript; charset=utf-8")
      .header("Access-Control-Allow-Origin", "*")
      .header("Cross-Origin-Resource-Policy", "cross-origin");
    if (!existsSync(embedFile)) {
      return reply
        .status(404)
        .send("/* Kindwall's widget isn't built. Run: pnpm --filter @kindwall/widget build */");
    }
    // Re-read in development so a rebuilt widget shows up without a restart.
    const script = cached ?? readFileSync(embedFile, "utf8");
    if (isProduction) cached = script;
    return reply.header("Cache-Control", "public, max-age=300").send(script);
  });

  // Any other page is a route in the dashboard, which decides what to show (including its own
  // "not found" page). The handler doesn't return the reply: awaiting a file that's still
  // streaming would only add listeners.
  app.setNotFoundHandler((request, reply) => {
    const isPage = request.method === "GET" && !request.url.startsWith("/api/");
    if (hasDashboard && isPage) {
      void reply.sendFile("index.html");
      return;
    }
    void reply.status(404).send({ error: { code: "not_found", message: "There's nothing here." } });
  });
}

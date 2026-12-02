import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyServerOptions } from "fastify";
import { CLIENT_HEADER } from "@kindwall/shared";
import type { Deps } from "./deps";
import { ApiError, forbidden, handleError } from "./http/errors";
import { accountRoutes } from "./modules/account";
import { publicRoutes } from "./modules/public";
import { spaceRoutes } from "./modules/spaces";
import { testimonialRoutes } from "./modules/testimonials";
import { wallRoutes } from "./modules/walls";
import { workspaceRoutes } from "./modules/workspaces";
import { serveStatic } from "./static";

const READ_ONLY = new Set(["GET", "HEAD", "OPTIONS"]);

/** The dashboard's pages. Collection and wall pages may be framed by customers' sites. */
function pagePolicy(url: string): string {
  const embeddable = /^\/(c|w)\//.test(url);
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${embeddable ? "*" : "'none'"}`,
  ].join("; ");
}

export async function buildApp(
  deps: Deps,
  options: { logger?: FastifyServerOptions["logger"] } = {},
) {
  const { settings } = deps;
  const app = Fastify({
    logger: options.logger ?? false,
    trustProxy: settings.TRUST_PROXY,
    bodyLimit: 512 * 1024,
  });

  app.setErrorHandler(handleError);
  await app.register(cookie);
  await app.register(multipart, {
    limits: {
      fileSize: Math.max(settings.MAX_IMAGE_BYTES, settings.MAX_VIDEO_BYTES) + 1,
      files: 3,
      fields: 40,
      fieldSize: 64 * 1024,
    },
  });
  await app.register(rateLimit, {
    max: settings.RATE_LIMIT_MAX,
    timeWindow: "1 minute",
    errorResponseBuilder: (_request, context) =>
      new ApiError(429, "rate_limited", `Too many requests. Try again in ${context.after}.`),
  });

  // Requests that change something must come from the dashboard: a header other sites can't
  // add to a cross-site request. Public endpoints (the collection form) are exempt.
  app.addHook("onRequest", async (request) => {
    if (READ_ONLY.has(request.method)) return;
    if (!request.url.startsWith("/api/") || request.url.startsWith("/api/public/")) return;
    if (request.headers[CLIENT_HEADER] !== "dashboard") {
      throw forbidden(
        `Send the ${CLIENT_HEADER}: dashboard header with requests that change something.`,
      );
    }
  });

  app.addHook("onSend", async (request, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    const type = String(reply.getHeader("Content-Type") ?? "");
    if (type.startsWith("text/html") && !reply.hasHeader("Content-Security-Policy")) {
      reply.header("Content-Security-Policy", pagePolicy(request.url));
    }
    if (request.url.startsWith("/api/") && !reply.hasHeader("Cache-Control")) {
      reply.header("Cache-Control", "no-store");
    }
    return payload;
  });

  publicRoutes(app, deps);
  accountRoutes(app, deps);
  workspaceRoutes(app, deps);
  spaceRoutes(app, deps);
  testimonialRoutes(app, deps);
  wallRoutes(app, deps);
  await serveStatic(app, deps);

  return app;
}

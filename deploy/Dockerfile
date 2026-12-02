# Kindwall container image.
#
#   docker build -f deploy/Dockerfile -t kindwall .
#
# The first stage installs dependencies and builds the widget, the dashboard and the server
# bundle. The final stage holds only what runs: the bundled server, the two builds it serves,
# and the SQL migrations it applies on start.

ARG NODE_IMAGE=node:22-alpine

FROM ${NODE_IMAGE} AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=true
RUN corepack enable
WORKDIR /src

# Manifests first, so the dependency layer is reused until a package.json or the lockfile changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/dashboard/package.json apps/dashboard/
COPY packages/config/package.json packages/config/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
COPY packages/widget/package.json packages/widget/
COPY tests/e2e/package.json tests/e2e/
RUN --mount=type=cache,id=kindwall-pnpm,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store \
      --filter "@kindwall/server..." --filter "@kindwall/dashboard..."

COPY . .
RUN pnpm --filter @kindwall/widget build \
 && pnpm --filter @kindwall/dashboard build \
 && pnpm --filter @kindwall/server build


FROM ${NODE_IMAGE}
LABEL org.opencontainers.image.title="Kindwall" \
      org.opencontainers.image.description="Collect testimonials, approve the good ones, and show them on your site." \
      org.opencontainers.image.source="https://github.com/patchyard/kindwall" \
      org.opencontainers.image.licenses="Apache-2.0"

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/data \
    DASHBOARD_DIR=/app/dashboard \
    WIDGET_DIR=/app/widget \
    MIGRATIONS_DIR=/app/migrations \
    MIGRATE_ON_START=true

WORKDIR /app
COPY --from=build /src/apps/server/dist/ ./
COPY --from=build /src/apps/dashboard/dist/ ./dashboard/
COPY --from=build /src/packages/widget/dist/ ./widget/
COPY --from=build /src/packages/database/migrations/ ./migrations/

# Run as the image's unprivileged `node` user; /data holds the generated secret and local files.
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=4 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/health" || exit 1

CMD ["node", "--enable-source-maps", "server.mjs"]

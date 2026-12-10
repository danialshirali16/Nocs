# syntax=docker/dockerfile:1

FROM node:26-bookworm-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates gosu \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.34.9
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM base AS runner
ARG APP_VERSION=0.2.2
ARG VCS_REF=unknown
ARG BUILD_DATE=unknown

LABEL org.opencontainers.image.title="Nocs" \
      org.opencontainers.image.description="Self-hosted private Markdown runbook workspace for teams and MCP agents" \
      org.opencontainers.image.source="https://github.com/danialshirali16/Nocs" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.created="${BUILD_DATE}"

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NOCS_DATA_DIR=/data \
    NOCS_APP_VERSION=${APP_VERSION}

WORKDIR /app
RUN useradd --system --create-home --uid 10001 nocs \
  && mkdir -p /data \
  && chown -R nocs:nocs /data \
  && chmod 0700 /data

COPY --from=build --chown=nocs:nocs /app/.next ./.next
COPY --from=build --chown=nocs:nocs /app/public ./public
COPY --from=build --chown=nocs:nocs /app/node_modules ./node_modules
COPY --from=build --chown=nocs:nocs /app/package.json ./package.json
COPY --from=build --chown=nocs:nocs /app/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=build --chown=nocs:nocs /app/tsconfig.json ./tsconfig.json
COPY --from=build --chown=nocs:nocs /app/next.config.ts ./next.config.ts
COPY --from=build --chown=nocs:nocs /app/scripts ./scripts
COPY --from=build --chown=nocs:nocs /app/src ./src
RUN chmod +x /app/scripts/docker/docker-entrypoint.sh

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["/app/scripts/docker/docker-entrypoint.sh", "pnpm", "start"]

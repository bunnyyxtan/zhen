# Zhen as a small container: the same Next.js app and the same SQLite snapshot, served by Next's standalone server.
# Stage 1 builds with every dependency (same commands as Vercel, see apps/web/vercel.json). Stage 2 carries only the
# files the server uses (about 60 MB), so the container can be the smallest size. Settings come from environment variables.
FROM node:24-bookworm-slim AS build

WORKDIR /app
COPY . .
RUN npm ci && npm run build -w @zhen/core -w @zhen/indexer && npm run build -w @zhen/web

FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

# apps/web is the working directory because the app reads data/zhen.db, data/stats.json and data/anchors.json from it.
WORKDIR /app/apps/web
COPY --from=build /app/apps/web/.next/standalone /app
COPY --from=build /app/apps/web/.next/static ./.next/static
COPY --from=build /app/apps/web/public ./public

EXPOSE 3000
LABEL zhen.rollout="4"
CMD ["node", "server.js"]

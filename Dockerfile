# Fallback host for Zhen: a plain Node server running `next start` with the SQLite snapshot unchanged.
# Same build as Vercel (see apps/web/vercel.json); every setting comes from environment variables set on the host.
FROM node:24-bookworm-slim

WORKDIR /app
COPY . .

# Dev dependencies are needed to build; NODE_ENV=production is set afterwards.
RUN npm ci && npm run build -w @zhen/core -w @zhen/indexer && npm run build -w @zhen/web

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1

# The app reads data/zhen.db, data/stats.json and data/anchors.json relative to apps/web.
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["sh", "-c", "npx next start -H 0.0.0.0 -p ${PORT:-3000}"]

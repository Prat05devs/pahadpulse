# The website on the shared droplet: Next's standalone server, built here and run as `node`.
# compose.production.yaml passes the public URLs as build arguments, because Next writes
# NEXT_PUBLIC_* values into the bundle at build time.

FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
# The droplet has 2 GB shared with other apps; cap the build's heap so it swaps rather than
# pushes a running app into the OOM killer.
RUN NODE_OPTIONS=--max-old-space-size=1024 npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Next rewrites regenerated pages under .next/server and keeps fetched data and optimised
# images in .next/cache, so .next belongs to the server's user; everything else stays root's.
RUN mkdir -p .next/cache && chown -R node:node .next
USER node
EXPOSE 3000
CMD ["node", "server.js"]

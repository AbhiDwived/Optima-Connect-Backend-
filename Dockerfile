# syntax=docker/dockerfile:1

# Fast deploy image. puppeteer-core avoids downloading Chrome during npm ci;
# provide PUPPETEER_EXECUTABLE_PATH at runtime if PDF/browser features are used.
FROM node:20-slim AS base
WORKDIR /app
COPY package.json package-lock.json .npmrc ./

# builder: full install (incl. devDependencies) needed to compile TypeScript.
# --legacy-peer-deps: node:20-slim's bundled npm auto-resolves mongodb's
# optional "gcp-metadata" peerDependency differently than newer npm and fails
# npm ci's lockfile-sync check looking for nested packages absent from the
# lockfile. This flag turns off npm 7+'s automatic peer-dependency
# resolution (the standard npm-documented fix for exactly this class of
# cross-version mismatch), sidestepping it without needing to reinstall npm
# itself first - that cost ~4.5 minutes of build time for no other benefit.
FROM base AS builder
RUN --mount=type=cache,target=/root/.npm npm ci --legacy-peer-deps
COPY . .
RUN npm run build

# prod-deps: a clean install of ONLY production dependencies, done fresh
# rather than via `npm prune --omit=dev` on top of the full builder install -
# prune has to walk and diff the entire installed tree to decide what to
# remove, which measured 14+ minutes on this host. A scoped `npm ci
# --omit=dev` reuses the same warm --mount=type=cache npm cache (nothing
# re-downloads) and just writes the files actually needed, which is far
# faster than prune's tree-diff-and-delete approach on a large tree.
FROM base AS prod-deps
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --legacy-peer-deps

FROM node:20-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
COPY package*.json ecosystem.config.cjs ./

# The app creates invoices/reports/logs dirs under /app on demand at runtime.
RUN chown node:node /app
USER node

EXPOSE 5000

CMD ["node_modules/.bin/pm2-runtime", "start", "ecosystem.config.cjs", "--env", "production"]

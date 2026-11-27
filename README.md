# Optima Connect — Backend API

Express + TypeScript + MongoDB REST API powering the Optima Connect multivendor
e-commerce platform: catalog, checkout, payments, shipping, seller
management, and a full in-house marketing/SEO analytics suite.

## Tech Stack

- **Runtime:** Node.js 20, Express 4, TypeScript
- **Database:** MongoDB via Mongoose
- **Search:** Elasticsearch (optional — falls back to MongoDB queries if unset)
- **Auth:** JWT (access + refresh tokens), Google OAuth (Passport), sessions
- **Payments:** HDFC SmartGateway (Juspay `expresscheckout-nodejs`)
- **Shipping:** Shiprocket API
- **Storage:** AWS S3
- **Notifications:** Nodemailer (SMTP), WhatsApp Business API, SMS gateway
- **Process manager:** PM2 (cluster mode, 2 instances by default)
- **Validation:** Zod
- **Scheduled jobs:** node-cron (stock alerts, price-drop alerts, cart
  abandonment, review requests, monthly tax reports, Shiprocket tracking sync)

## Prerequisites

- Node.js `>= 20` (see `.nvmrc`)
- A running MongoDB instance
- (Optional) Elasticsearch instance for product search
- Credentials for whichever third-party integrations you need locally
  (Shiprocket, AWS S3, SMTP, WhatsApp, SMS, HDFC payments, Google OAuth)

## Getting Started

```bash
npm install
cp .env.example .env   # fill in the values for your environment
npm run dev             # starts on http://localhost:5000 (or $PORT)
```

The dev server uses `ts-node-dev` with hot reload. On boot it connects to
MongoDB, seeds GST rates and HSN codes if missing, and ensures the
Elasticsearch product index exists (skipped silently if `ELASTICSEARCH_NODE`
isn't set).

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload (`ts-node-dev`) |
| `npm run build` | Type-check and compile to `dist/` (`tsc -p tsconfig.deploy.json`) |
| `npm start` | Run the compiled build (`node dist/server.js`) |
| `npm run start:pm2` | Run under PM2 in cluster mode (`ecosystem.config.cjs`) — used in production |
| `npm run reload:pm2` | Zero-downtime reload of the PM2 cluster |
| `npm run lint` / `lint:fix` | ESLint check / autofix |
| `npm run prettier` / `prettier:fix` | Format `src/` with Prettier |
| `npm run reindex:products` | Rebuild the Elasticsearch product index from MongoDB |
| `npm run test-order` | Manual script to exercise order-creation flow |
| `npm run test-whatsapp` | Manual script to test the WhatsApp integration |

## Environment Variables

Set these in your own `.env` (never commit real secrets). Grouped by area:

**Core**
`NODE_ENV`, `PORT`, `DATABASE_URL`, `DOMAIN_URL`, `NEXT_PUBLIC_SITE_URL`

**Auth**
`JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_SECRET`,
`JWT_REFRESH_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `SESSION_SECRET`,
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`

**Email**
`ADMIN_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`

**Payments (HDFC SmartGateway / Juspay)**
`PAYMENT_MERCHANT_ID`, `PAYMENT_KEY_UUID`, `PAYMENT_CLIENT_ID`,
`HDFC_MERCHANT_ID`, `HDFC_KEY_UUID`, `HDFC_PAYMENT_PAGE_CLIENT_ID`

> The HDFC private key, public key, and `config.json` normally live at
> `src/app/modules/payment/hdfc/` and are **gitignored** — provision them
> separately per environment. The app boots fine without them; the payment
> service just logs a warning and disables the HDFC integration until they're
> present.

**Shipping (Shiprocket)**
`SHIPROCKET_BASE_URL`, `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`,
`SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_WEBHOOK_TOKEN`

**Storage (AWS S3)**
`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET`

**SMS / WhatsApp**
`SMS_BASE_URL`, `SMS_AUTHENTIC_KEY`, `SMS_SENDER_ID`, `SMS_ROUTE`,
`SMS_TEMPLATE_ID`, `WHATSAPP_BASE_URL`, `WHATSAPP_API_KEY`,
`WHATSAPP_FROM_NUMBER`, `WHATSAPP_DEFAULT_IMAGE_URL`

**Search (Elasticsearch — optional)**
`ELASTICSEARCH_NODE`, `ELASTICSEARCH_API_KEY`, `ELASTICSEARCH_USERNAME`,
`ELASTICSEARCH_PASSWORD`, `ELASTICSEARCH_PRODUCT_INDEX`

## Project Structure

```
src/
  app.ts                 # Express app: middleware, CORS, security headers, route mounting
  server.ts               # Entry point: MongoDB connect, seeding, cron jobs, graceful shutdown
  app/
    config/                # Env/config loader, Passport strategy
    routes/                 # Top-level router (mounts every module under /api)
    middlewares/            # Auth guards, error handling, validation
    errors/                 # Centralized error classes/handlers
    interface/               # Shared TypeScript interfaces
    builder/                 # Query builder utilities (filter/sort/paginate)
    elasticsearch/            # ES client + product index management
    notifications/            # Email / SMS / WhatsApp dispatch
    cron/                     # Scheduled jobs (alerts, reports, sync)
    utils/                    # Shared helpers
    modules/                  # Feature modules (route + controller + service + model per module):
      auth, user, seller, sellerRequest, sellerSettings, product, category,
      brand, slug, subslug, cart, cartActivity, checkout, coupon, payment,
      address, courier, shiprocket, subscription, withdrawal, review,
      wishlist, follow, banner, blog, inquiry, contact, newsletter,
      notification, notificationLog, tax, gst, hsn, reports, return,
      upload, revalidate, adminAuditLog, marketing/ (full SEO + growth
      analytics suite: keywords, backlinks, campaigns, attribution,
      customer-journey, competitors, AI assistant, executive dashboard, etc.)
```

All API routes are mounted under `/api` (see `src/app/routes/index.ts` for
the full path list — one entry per module above, plus `/api/health` for
health checks).

## Health Check

```
GET /api/health
```
Returns `{ success: true, message: "Server is running", timestamp }`.

## Deployment

Two supported paths:

- **Docker** (`Dockerfile`): multi-stage build — `npm ci` → `npm run build`
  → `npm prune --omit=dev` in the builder stage, then a slim runtime image
  running `pm2-runtime start ecosystem.config.cjs --env production` on port
  `5000`.
- **Nixpacks** (`nixpacks.toml`): same build steps, used by platforms like
  Railway/Dokploy that build directly from Nixpacks instead of the Dockerfile.

`ecosystem.config.cjs` runs the app under PM2 in cluster mode (2 instances by
default, override with `PM2_INSTANCES`). Cron jobs are guarded to only run on
`NODE_APP_INSTANCE=0` so they don't fire once per cluster worker.

## Notes

- CORS is locked to an explicit allowlist of frontend origins in `app.ts`
  (production domains + local dev ports) — add new frontend origins there.
- Security headers are set via `helmet`; CSP/COEP are intentionally disabled
  since this API only ever serves JSON to a separate frontend, never HTML.
- Debug-only routes (`/checkout-debug`, `/gst-debug`) exist for
  troubleshooting checkout/tax calculations — not intended for production
  traffic.

# Phase 8 — Rollout Runbook

Operational checklist for `AGGREGATOR_INTEGRATION_FLOW.md`'s Phase 8. Unlike
Phases 0–7, most of this isn't code — it's steps a human runs once (and
credential rotation, periodically) against the real Shiprocket account and
dashboard. Nothing here has a sandbox to fall back to: Shiprocket has no
isolated test environment, so "controlled" means small, clearly-tagged real
orders, not fake ones.

## RO1 — Controlled live test orders

```bash
npm run test-order -- --seller <sellerEmail> --pincode <deliverablePincode>
```

Creates one real `Checkout` + `Fulfillment`, tagged unambiguously as a test
order (`shippingDetails.deliveryNote` / `fullName` both say so), and pushes
it through the exact same code path (`courier.service.ts#createCourierRequest`)
a seller's real "Request Courier" button uses — same idempotency guard, same
`CREATE_UNKNOWN` handling, same Shipment linkage. It does **not** touch the
payment gateway (no charge is made) — `paymentMethod` is set to `cod`
unconditionally so nothing downstream expects a captured payment.

Requirements before running:
- `<sellerEmail>` must be a real, approved seller with `brand.address`
  (including `postalCode`) already set — the script fails fast with a clear
  message if not, it does not fabricate a seller. The seller needs at least
  one product listed (or pass `--product <productId>` explicitly).
- `<deliverablePincode>` should be a pincode you know Shiprocket can actually
  serve from that seller's pickup location (your own office/warehouse pincode
  is usually a safe, known-serviceable choice) — this exercises the real
  serviceability check (P2_1), not a mocked one.

Clean up afterward:

```bash
npm run test-order -- --cancel <orderId>
```

(the create command prints the order id on success). This calls the same
`cancelFulfillmentsForOrder` path a real cancellation uses — if a real AWB
was already assigned, it calls Shiprocket's cancel API for real, not just
locally.

See `../checkout/test-order-creation.ts` for full flag reference (`--help`).

## RO2 — End-to-end pass (per role, prepaid + COD)

RO1's script only proves the backend courier push. This is a manual pass
through the actual UI, once per combination below, before declaring rollout
done. Use small real amounts, not `test-order-creation.ts` output, for the
prepaid rows — that script deliberately skips payment.

| Role | Payment | What to verify |
|---|---|---|
| Customer | Prepaid (razorpay) | Checkout shows per-seller delivery estimate (U1) → order confirmation shows shipment grouping (U2) → order-history page shows each fulfillment's own status (U3) |
| Customer | COD | Same as above, `codAmount` on the Shiprocket order matches `grandTotal` |
| Customer | Either | Public tracking page (`/track/[awb]`) works logged out, for each fulfillment's own AWB (U4) |
| Customer | Either | Status-change email + WhatsApp arrive on a real transition (ship → deliver) (U5) |
| Customer | Either | Return/exchange/cancel request submits and reaches the seller/admin queue (U6) |
| Seller | Either | Fulfillment queue shows the new order (S2); both self-ship and request-courier actions work (S3/S4) |
| Seller | Either | Label/manifest download works post-ship (S5); tracking view matches the customer's (S6) |
| Admin | Either | Control tower shows the shipment across sellers (A1); manual retry works on a deliberately-failed test fulfillment (A5) |
| Admin | Either | An `IntegrationAlert` fires and the admin email arrives for at least one deliberately-forced failure (A6) — see RO5 |
| Multi-seller cart | Either | A cart with 2+ sellers produces 2+ independent `Fulfillment`s, 2+ Shiprocket orders, and the order-level status only advances to `Shipped` once every seller has shipped (not on the first) |

## RO3 — Manual webhook registration at the Shiprocket dashboard

Code side is already done (`P3_1`) — this is the one-time dashboard action:

1. Log in to the Shiprocket dashboard with the **dedicated API user** (RO4),
   not a personal login.
2. Settings → API → Webhooks (or Configure Webhook, naming varies by
   Shiprocket UI version).
3. Register **`https://<your-domain>/api/logistics/events`** — the neutral
   alias (`logisticsWebhook.route.ts`), not `/api/shiprocket/webhook`. Some
   webhook validators reject a callback URL containing a vendor name; the
   alias exists specifically to avoid that. Both paths hit the same handler,
   so this is purely which one Shiprocket calls.
4. If `SHIPROCKET_WEBHOOK_TOKEN` is set in the environment, configure the
   matching secret/header on Shiprocket's side so it sends `x-api-key` —
   `shiprocket.controller.ts` validates it when the env var is present, skips
   validation when it isn't. Set the env var in production before relying on
   this; an unset token means the webhook accepts unauthenticated calls.
5. Verify it's live: trigger a real status change (ship a real or RO1 test
   order, or wait for one already in transit to move), then confirm the
   `Shipment.status` updated in the DB **without** waiting for the 30-minute
   reconciliation cron to catch it — check `updatedAt`/`lastCheckedAt` on the
   `Shipment` record, or just watch the order-history page update live.

## RO4 — Dedicated API user + credential rotation

**One-time:** confirm `SHIPROCKET_EMAIL`/`SHIPROCKET_PASSWORD` are a
dedicated API user (dashboard → Settings → API → "Add New API User"), not the
primary account login. This can't be verified from code — it's an
account-side setting. If the current credentials in production are the
primary login, create a dedicated API user and rotate onto it using the steps
below.

**Rotation runbook** (do this if credentials are ever suspected leaked, or on
whatever periodic cadence your security policy requires):

1. In the Shiprocket dashboard, create a **new** API user (don't reuse the
   old one's password reset — a distinct user makes old-vs-new traceable in
   Shiprocket's own audit log, if it has one).
2. Update `SHIPROCKET_EMAIL`/`SHIPROCKET_PASSWORD` in Railway's environment
   variables for the backend service — **not** just the local `.env**` — this
   project's Railway/nixpacks build uses its own env vars, separate from
   local `.env` (see the repo's deployment notes); a local-only update does
   nothing for production.
3. Redeploy / restart the backend so `shiprocket.auth.service.ts`'s cached
   token (from the old credentials) is dropped and a fresh login happens on
   the old credentials' next use — or trigger a forced re-auth by restarting
   the process, since the token cache is in-memory only.
4. Verify: run RO1's test-order script against production (or hit
   `GET /api/shiprocket/account/wallet-balance` as admin) — a successful
   response confirms the new credentials authenticate.
5. Deactivate/delete the old API user in the Shiprocket dashboard once step 4
   confirms the new one works — don't leave both active longer than needed to
   verify the cutover.

## RO5 — Monitoring on failed fulfillment pushes

Already real, not just a plan: every `CREATE_UNKNOWN` / `CANCEL_FAILED` /
`PERSIST_FAILED` / `CANCELED_MID_CREATE` calls
`recordIntegrationAlert` (`../fulfillment/integrationAlert.service.ts`),
which persists a resolvable `IntegrationAlert` row **and** emails
`ADMIN_EMAIL` — throttled to at most one email per alert `type` per 15
minutes so a Shiprocket outage doesn't flood the inbox; every occurrence is
still persisted and visible in full under admin → control tower → Alerts
regardless of the email throttle.

What this doesn't do, by design (not yet built — revisit if failure volume
outgrows a single email recipient and a DB list):
- No Slack/PagerDuty/SMS escalation — email only.
- No rate/volume alerting on its own meta ("alerts are firing unusually
  often") — you'd currently notice a storm by checking the admin Alerts tab,
  not by being paged for the storm itself.
- No dedicated `/health`-style check for "is the Shiprocket integration
  itself healthy" — the repo's `/health` route is a generic liveness probe,
  unrelated to courier push failures specifically.

To verify RO5 is working before rollout: force one real failure (e.g. run
RO1's test-order script with a `--seller` whose `brand.address.postalCode`
is temporarily invalid) and confirm both the DB record and the admin email
show up.

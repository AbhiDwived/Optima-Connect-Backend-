# Shiprocket Integration

Full architecture, phase-by-phase design, and status aggregation rules live in
[`AGGREGATOR_INTEGRATION_FLOW.md`](../../../../../AGGREGATOR_INTEGRATION_FLOW.md)
at the repo root — read that first for *why* things are shaped this way. This
file is the practical "where's the code / how do I run it" reference.

## Architecture in one paragraph

One marketplace checkout can contain items from multiple sellers. Each
seller's slice of an order is a `Fulfillment` (`../fulfillment/`), keyed on
`orderId + sellerId + warehouseId` (warehouse is a placeholder today —
`Seller.brand.address` only supports one warehouse per seller — but the key
shape is future-proofed). Each `Fulfillment` gets its own Shiprocket order,
its own `Shipment` record (AWB, courier, provider IDs), and its own status
lifecycle — there is **no single `shiprocketOrderId` per checkout** anymore.
`Checkout`'s flat `shiprocketOrderId`/`awbNumber`/`courierName` fields are
kept as a best-effort mirror of whichever fulfillment shipped most recently,
for legacy single-shipment UI only — never treat them as authoritative for a
multi-seller order.

## Where the code lives

| Concern | File |
|---|---|
| Config (base URL, timeout, fallback pickup) | `shiprocket.config.ts` |
| Auth (token cache, 401 re-auth-and-retry) + endpoint-aware retry policy | `shiprocket.auth.service.ts` |
| Low-level Shiprocket API calls (order create, AWB, pickup, label/manifest, tracking, NDR, cancel) | `shiprocket.service.ts` |
| Pickup-location sync (create/reuse a seller's Shiprocket pickup location) | `pickupLocation.service.ts` |
| HTTP layer for the routes below | `shiprocket.controller.ts` |
| Per-fulfillment orchestration (idempotency guard, `CREATE_UNKNOWN` handling, Shipment linkage) | `../courier/courier.service.ts` |
| Fulfillment split, weight resolution, cancellation | `../fulfillment/fulfillment.service.ts` |
| Status normalization + 3-level (Shipment → Fulfillment → Order) aggregation | `../fulfillment/statusAggregation.service.ts` |
| Failed-push alerting (persisted + throttled admin email) | `../fulfillment/integrationAlert.service.ts` |
| 30-min reconciliation cron (webhook is primary, this is the fallback) | `../../cron/shiprocketTrackingSync.ts` |
| Reverse logistics (return/exchange pickup) | `../return/return.service.ts` |

## Setup

```
SHIPROCKET_BASE_URL=https://apiv2.shiprocket.in/v1/external
SHIPROCKET_EMAIL=your_shiprocket_email@example.com
SHIPROCKET_PASSWORD=your_shiprocket_password
SHIPROCKET_TIMEOUT_MS=15000                # optional, defaults to 15000
SHIPROCKET_FALLBACK_PICKUP_LOCATION=Primary # optional
SHIPROCKET_WEBHOOK_TOKEN=...                # optional - if set, webhook requires x-api-key to match
```

See `.env.example` at the repo root for the full list alongside every other
required variable.

**`SHIPROCKET_EMAIL`/`SHIPROCKET_PASSWORD` must be a dedicated API user**
(Shiprocket dashboard → Settings → API → create a new API user), not the
primary account login. Shiprocket has no isolated sandbox — a valid
credential pair acts on the real account, so a compromised or overshared
primary login is a real-money/real-shipment risk, not just a dev
inconvenience.

## Routes

Mounted at `/api/shiprocket` (`shiprocket.route.ts`) and `/api/courier`
(`courier.route.ts`); the webhook additionally has a neutral alias at
`/api/logistics/events` (`logisticsWebhook.route.ts`) — **register the
neutral alias in Shiprocket's dashboard**, not `/api/shiprocket/webhook`
(some webhook validators reject a callback URL containing a vendor name).
Both paths hit the same handler.

Per-fulfillment shipping actions (create/ship, generate label+manifest, look
up a fulfillment id for an order) are under `/api/courier` — see
`courier.route.ts`. Admin visibility (control tower, NDR, RTO, courier
performance, failed-integration alerts, manual retry) is under
`/api/shiprocket/admin/*` — see the bottom of `shiprocket.route.ts`.

## Testing

No isolated sandbox exists, so "testing" means controlled live orders
against the real account. Run:

```bash
npm run test-order -- --seller <sellerEmail> --pincode <deliverablePincode>
```

See [`ROLLOUT.md`](./ROLLOUT.md) and `../checkout/test-order-creation.ts` for
full usage, safety notes, and the `--cancel <orderId>` cleanup flag. It
creates one real `Checkout` + `Fulfillment` + Shiprocket order tagged as a
test order (clearly marked in the delivery note), pushes it through the
exact same `courier.service.ts` code path a seller's "Request Courier"
button uses, and prints the result — it does not touch the payment gateway.

## Notes

- **Idempotency:** every fulfillment's Shiprocket order-create call is keyed
  on a deterministic reference `IG-{fulfillmentId}` — see
  `courier.service.ts`. A timeout/5xx on that specific call is never
  auto-retried (see `CREATE_UNKNOWN` in `AGGREGATOR_INTEGRATION_FLOW.md`,
  finding #13) — it escalates to an admin alert instead.
- **Status vocabulary:** `Shipment.status` is this codebase's own normalized
  vocabulary, not Shiprocket's raw wire format — see
  `statusAggregation.service.ts` for the `SHIPROCKET_STATUS_MAP` equivalent
  and the ordered, terminal/non-terminal rule lists that roll a Shipment's
  status up to its Fulfillment and Order.
- **NDR is a live Shiprocket proxy**, not backed by a local record — fine for
  today's volume, revisit only if that stops being true
  (`AGGREGATOR_INTEGRATION_FLOW.md` finding #6).

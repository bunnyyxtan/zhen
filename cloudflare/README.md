# Zhen on Cloudflare

A Worker (`src/index.ts`) in front of one container that runs the same `next start` as before, with the SQLite
snapshot unchanged. The verdict engine, the v1 engine hash, the v2 public proof hash and the verify flow are the same
code, so their output does not change. The Worker also caches finished HTML pages at the edge, using the
`Cache-Control` that `apps/web/proxy.ts` sets, so most page views never wake the container.

Container cost on Workers Paid: the smallest size (`lite`: 1/16 vCPU, 256 MiB, 2 GB disk) sleeps after 5 quiet minutes
and is billed only while awake, against the monthly allowance that comes with the plan. It was tested with those exact
limits (about 100 MiB at peak under a 16-request burst, no out-of-memory kill). The first uncached request after a sleep
waits for a cold start (about 15 s). If that is too slow, `instance_type: "basic"` is about 4x faster at 4x the memory cost.

## One-time setup (you do these, nothing here prints a secret)

1. Docker running on the machine that deploys (Docker Desktop), because Wrangler builds the image locally.
2. `cd cloudflare && npm install`
3. `npx wrangler login` (browser approval).

## Secrets and variables

Set each with `npx wrangler secret put NAME` (it prompts for the value; nothing is stored in git). Set only the ones
production on Vercel used.

| Name | Kind | What it is |
| --- | --- | --- |
| `ZHEN_RPC` | secret | X Layer RPC URL used by the server |
| `ZHEN_RPC_POOL` | secret | optional extra RPC URLs |
| `ZHEN_SIGNER_KEY` | secret | API signer key for badge signatures (never the owner key) |
| `ZHEN_PAY_TO` | var | x402 payTo address |
| `ZHEN_DEEP_CHECK_PAID` | var | `true` = deep check costs 0.002 USD₮0 |
| `ZHEN_PAYMENTS_ENABLED` | var | `true` only if /check itself is metered |
| `OKX_API_KEY`, `OKX_SECRET_KEY`, `OKX_PASSPHRASE` | secret | OKX x402 facilitator |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | secret | alerts, usage ledger and counters (same store as before keeps history) |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | secret | alternative name for the same store |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `ZHEN_TELEGRAM_BOT_USERNAME` | secret / var | Telegram alerts |
| `CRON_SECRET` | secret | protects `/api/v1/alerts/run` |
| `ZHEN_ADMIN_TOKEN` | secret | admin switch route |
| `ZHEN_SITE_URL` | var | address used in links and share cards: the preview URL first, `https://usezhen.xyz` at cutover |
| `ZHEN_ANCHOR_ADDRESS`, `ZHEN_ANCHOR_CHAIN_ID` | var | already in `wrangler.jsonc` |

Vercel-only settings (`EDGE_CONFIG`, `VERCEL_*`) are not used here. The launch switch then falls back to the variables
above, so set `ZHEN_DEEP_CHECK_PAID` and `ZHEN_PAYMENTS_ENABLED` to match what production had.

## Deploy a preview (no DNS change)

```powershell
cd cloudflare
npx wrangler deploy
```

The result is `https://zhen.<your-subdomain>.workers.dev`. Leave `usezhen.xyz` pointing wherever it points now.

## Check it against what the live site did

- `/api/v1/check?name=1056.2.323` body and headers, including `X-Zhen-Block`.
- `/api/v1/deep-check?name=1056.2.323` returns 402 with price `0.002` and the same `payTo`.
- `node scripts/verify.mjs 58.2.323 --api <preview>` and `1056.2.323` both exit 0.
- `proof.verdictHash` and the top-level `verdictHash` match the values in a saved response.
- `/status` shows the same latest anchor; the banner on a verdict page turns green.
- Pages in both languages (`/zh/...`), `/robots.txt`, `/llms.txt`, `/.well-known/agent.json`, `/openapi.json`.

## Cutover (only after approval), one subdomain at a time

Add the custom domain to the Worker in the Cloudflare dashboard (Workers, zhen, Settings, Domains and Routes), then
check, then the next: `docs.usezhen.xyz`, `status.usezhen.xyz`, `app.usezhen.xyz`, then `usezhen.xyz` and `www`.
Set `ZHEN_SITE_URL` to `https://usezhen.xyz` at the last step. SSL mode Full (strict), Always Use HTTPS on.
Rollback for any one name: remove its custom domain from the Worker (or point its record back).

## What is different from Vercel

- No Vercel CDN: the Worker's edge cache replaces it (works on custom domains, not on `workers.dev`).
- The watchlist sweep (`/api/v1/alerts/run`) is called by cron-job.org; point that job at the new address.
- The container keeps the snapshot in its image: a re-snapshot means a new `wrangler deploy`.

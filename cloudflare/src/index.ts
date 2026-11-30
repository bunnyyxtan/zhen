// Worker in front of the Zhen container. It does three things:
//  1. forwards every request to one container that runs `next start` (same app, same SQLite snapshot as before),
//  2. keeps the original host in x-forwarded-host so proxy.ts can route app./docs./status. correctly,
//  3. caches finished page responses at the edge using the Cache-Control that proxy.ts already sets, so most page views
//     never wake the container.
import { Container, getContainer } from '@cloudflare/containers'

/** Settings the app reads (apps/web). Values come from Cloudflare vars and secrets; unset names are skipped. */
const PASS_THROUGH = [
  'ZHEN_SITE_URL',
  'ZHEN_RPC',
  'ZHEN_RPC_POOL',
  'ZHEN_REGISTRY_ADDRESS',
  'ZHEN_SIGNER_KEY',
  'ZHEN_PAY_TO',
  'ZHEN_PAYMENTS_ENABLED',
  'ZHEN_DEEP_CHECK_PAID',
  'ZHEN_ADMIN_TOKEN',
  'ZHEN_REPO_PUBLIC',
  'ZHEN_TEST_WALLETS',
  'ZHEN_USAGE_DISABLE_REDIS',
  'ZHEN_ALLOW_LOCAL_WEBHOOK',
  'ZHEN_ANCHOR_ADDRESS',
  'ZHEN_ANCHOR_CHAIN_ID',
  'ZHEN_ANCHOR_RPC',
  'ZHEN_ANCHOR_PUBLIC_RPC',
  'ZHEN_ANCHOR_FROM_BLOCK',
  'ZHEN_TELEGRAM_BOT_USERNAME',
  'ZHEN_TELEGRAM_API_BASE',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_WEBHOOK_SECRET',
  'OKX_API_KEY',
  'OKX_SECRET_KEY',
  'OKX_PASSPHRASE',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'KV_REST_API_URL',
  'KV_REST_API_TOKEN',
  'CRON_SECRET',
] as const

const PORT = 3000

interface Env {
  ZHEN_APP: DurableObjectNamespace
  [name: string]: unknown
}

export class ZhenApp extends Container<Env> {
  defaultPort = PORT
  // Sleep after a few quiet minutes: nothing is billed while asleep, and the edge cache serves repeat page views
  // without waking it. The first uncached request after a sleep waits for a cold start (about 15 s on lite).
  sleepAfter = '5m'
  enableInternet = true

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    const vars: Record<string, string> = {
      NODE_ENV: 'production',
      PORT: String(PORT),
      // proxy.ts calls its own API through this address instead of the public host.
      ZHEN_SELF_ORIGIN: `http://127.0.0.1:${PORT}`,
    }
    for (const name of PASS_THROUGH) {
      const value = env[name]
      if (typeof value === 'string' && value !== '') vars[name] = value
    }
    this.envVars = vars
  }
}

/** Only plain page loads are cached: client-side navigations (RSC) and anything with credentials always go through. */
function cacheable(request: Request): boolean {
  if (request.method !== 'GET') return false
  const h = request.headers
  return !h.has('rsc') && !h.has('next-router-state-tree') && !h.has('next-router-prefetch') && !h.has('authorization') && !h.has('cookie')
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const cache = (caches as unknown as { default: Cache }).default
    const useCache = cacheable(request)

    if (useCache) {
      const hit = await cache.match(request)
      if (hit) {
        const res = new Response(hit.body, hit)
        res.headers.set('x-zhen-edge', 'HIT')
        return res
      }
    }

    const forwarded = new Request(request)
    forwarded.headers.set('x-forwarded-host', url.host)
    forwarded.headers.set('x-forwarded-proto', url.protocol.replace(':', ''))
    const response = await getContainer(env.ZHEN_APP, 'main').fetch(forwarded)

    const out = new Response(response.body, response)
    out.headers.set('x-zhen-edge', 'MISS')
    if (useCache && response.status === 200) {
      const control = response.headers.get('cache-control') ?? ''
      if (/\bpublic\b/.test(control) && /s-maxage=\d+/.test(control)) {
        const stored = new Response(out.clone().body, out)
        stored.headers.delete('vary') // the Cache API does not vary; RSC requests never reach it (see cacheable)
        stored.headers.delete('set-cookie')
        ctx.waitUntil(cache.put(request, stored))
      }
    }
    return out
  },
}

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
  /** Changes with every deploy of the Worker. */
  CF_VERSION_METADATA?: { id: string }
  [name: string]: unknown
}

export class ZhenApp extends Container<Env> {
  defaultPort = PORT
  // The cron below pings every 4 minutes through the judging week, so this is only a safety margin if a ping is missed.
  // After that week remove the cron trigger: the container then sleeps after 15 quiet minutes and bills nothing asleep.
  // The first uncached request after a sleep waits for a cold start (about 15 s on lite).
  sleepAfter = '15m'
  enableInternet = true

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Read at every container start. After changing a variable, redeploy with a changed image so the container restarts.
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

/** Text a verdict page shows when one of its X Layer reads failed; such a page is never returned or cached as it is. */
const BAD_PAGE = /not anchored yet|Could not read X Layer|"anchored":\s*false|0\.0\.0\.0:3000/
/** What a browser is told about a page the edge caches: ask again every time (the edge copy answers fast), never show a stale page. */
const BROWSER_CACHE = 'public, max-age=0, must-revalidate'
const VERDICT_PATH = /^\/(zh\/)?(c|n|processors|a)\//

/** Only plain page loads are cached: client-side navigations (RSC) and anything with credentials always go through. */
function cacheable(request: Request): boolean {
  if (request.method !== 'GET') return false
  const h = request.headers
  return !h.has('rsc') && !h.has('next-router-state-tree') && !h.has('next-router-prefetch') && !h.has('authorization') && !h.has('cookie')
}

async function handle(request: Request, env: Env, ctx: ExecutionContext, refresh = false): Promise<Response> {
    const url = new URL(request.url)
    const cache = (caches as unknown as { default: Cache }).default
    // Cached pages are keyed by the Worker version, so a deploy never serves HTML that points at the previous build's files.
    const cacheKey = new Request(`${request.url}${request.url.includes('?') ? '&' : '?'}__zv=${env.CF_VERSION_METADATA?.id ?? ''}`)
    const useCache = cacheable(request)

    // refresh: the cron re-renders its pages on every tick, so they are replaced before they expire and never stale.
    if (useCache && !refresh) {
      const hit = await cache.match(cacheKey)
      if (hit) {
        const res = new Response(hit.body, hit)
        res.headers.set('x-zhen-edge', 'HIT')
        res.headers.set('cache-control', BROWSER_CACHE) // the edge keeps its copy; a browser asks again on every visit
        return res
      }
    }

    const forwarded = new Request(request)
    forwarded.headers.set('x-forwarded-host', url.host)
    forwarded.headers.set('x-forwarded-proto', url.protocol.replace(':', ''))
    // The app rate-limits on the first x-forwarded-for entry; give it the visitor's address, not nothing.
    const visitor = request.headers.get('cf-connecting-ip')
    if (visitor) forwarded.headers.set('x-forwarded-for', visitor)
    // A container that is still starting answers 5xx. For plain page loads wait and try again, so a visitor sees a
    // slow page instead of an error (up to six more tries, three seconds apart, which covers a cold start).
    const container = getContainer(env.ZHEN_APP, 'main')
    let response = await container.fetch(new Request(forwarded))
    for (let retry = 0; retry < 6 && request.method === 'GET' && response.status >= 500; retry++) {
      await new Promise((done) => setTimeout(done, 3000))
      response = await container.fetch(new Request(forwarded))
    }

    // A verdict page that failed to read X Layer (a cold first call) is rendered again before the visitor sees it, so the
    // first visit looks like the second. The page is read in full here, which only costs the first, uncached view.
    let body: BodyInit | null = response.body
    let bad = false
    if (useCache && VERDICT_PATH.test(url.pathname) && response.status === 200 && (response.headers.get('content-type') ?? '').includes('text/html')) {
      let text = await response.text()
      for (let again = 0; again < 3 && BAD_PAGE.test(text); again++) {
        await new Promise((done) => setTimeout(done, 1500))
        const next = await container.fetch(new Request(forwarded))
        if (next.status !== 200) break
        response = next
        text = await response.text()
      }
      body = text
      bad = BAD_PAGE.test(text)
    }
    const out = new Response(body, response)
    out.headers.delete('content-length')
    if (useCache && /\bs-maxage=/.test(response.headers.get('cache-control') ?? '')) out.headers.set('cache-control', BROWSER_CACHE)
    out.headers.set('x-zhen-edge', 'MISS')
    // Safety net: a redirect must never leave for the container's own address.
    const location = out.headers.get('location')
    if (location && /^https?:\/\/(0\.0\.0\.0|127\.0\.0\.1|localhost):\d+/.test(location)) {
      out.headers.set('location', location.replace(/^https?:\/\/[^/]+/, url.origin))
    }
    if (useCache && response.status === 200 && !bad) {
      const control = response.headers.get('cache-control') ?? ''
      if (/\bpublic\b/.test(control) && /s-maxage=\d+/.test(control)) {
        // The visitor gets the stream as it arrives; a copy is stored afterwards, and only if it is a good page: one
        // that failed to read X Layer (a slow RPC call) must not stay cached for an hour.
        const copy = out.clone()
        ctx.waitUntil(
          (async () => {
            const text = await copy.text()
            if (/not anchored yet|Could not read X Layer|"anchored":\s*false|0\.0\.0\.0:3000/.test(text)) return
            const stored = new Response(text, copy)
            stored.headers.delete('vary') // the Cache API does not vary; RSC requests never reach it (see cacheable)
            stored.headers.delete('set-cookie')
            stored.headers.delete('content-length')
            stored.headers.delete('content-encoding')
            await cache.put(cacheKey, stored)
          })(),
        )
      }
    }
    return out
}

/** Pages worth keeping fresh in the edge cache once the real domain is live (judges land on these first). */
const WARM = [
  'https://usezhen.xyz/',
  'https://usezhen.xyz/zh',
  'https://app.usezhen.xyz/check',
  'https://app.usezhen.xyz/c/0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6/1056',
  'https://app.usezhen.xyz/c/0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6/58',
  'https://status.usezhen.xyz/',
  'https://docs.usezhen.xyz/',
  'https://app.usezhen.xyz/c/0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6/363',
  'https://app.usezhen.xyz/zh/c/0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6/1056',
  'https://usezhen.xyz/pricing',
  'https://docs.usezhen.xyz/api',
  'https://docs.usezhen.xyz/checks',
  'https://docs.usezhen.xyz/badges',
  'https://app.usezhen.xyz/badges',
  'https://app.usezhen.xyz/a/0x442b82eecf854bd8e10805516b4856bcdd24f298',
  'https://app.usezhen.xyz/a/0xb98caf9b4cebb4b6a3609a1672eaf28d9baeed79',
  'https://app.usezhen.xyz/a/0x983317279a43e19a9000950e1db64ab1ab4a959e',
  'https://app.usezhen.xyz/zh/check',
  'https://app.usezhen.xyz/api/v1/check?name=1056.2.323',
  'https://app.usezhen.xyz/api/v1/check?name=58.2.323',
]

/**
 * Every 4 minutes: ping the container so it never sleeps, and, once ZHEN_SITE_URL is the real domain, run the main
 * pages through the normal handler so a visitor finds them already in the edge cache (a cache hit costs nothing).
 */
async function keepWarm(env: Env, ctx: ExecutionContext): Promise<void> {
  const ping = new Request('https://warm.invalid/robots.txt', { headers: { 'x-forwarded-host': 'usezhen.xyz' } })
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await getContainer(env.ZHEN_APP, 'main').fetch(ping.clone())
    if (res.status < 500) break
  }
  if (!String(env.ZHEN_SITE_URL ?? '').includes('usezhen.xyz')) return
  for (const url of WARM) {
    try {
      await (await handle(new Request(url), env, ctx, true)).arrayBuffer()
    } catch {
      // The next tick tries again.
    }
  }
}

export default {
  fetch: handle,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(keepWarm(env, ctx))
  },
}

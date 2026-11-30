import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { ROOT_HOST, sectionOf, siteLink } from './lib/hosts'

/** Subdomains whose front page is one section of the site; every other path is served as usual. */
const SECTION_HOSTS: Readonly<Record<string, string>> = {
  'docs.usezhen.xyz': '/docs',
  'status.usezhen.xyz': '/status',
  'app.usezhen.xyz': '/app',
}

/** docs.usezhen.xyz/api is the short form of the API reference. */
const DOC_ALIASES: Readonly<Record<string, string>> = { '/api': '/docs/api', '/checks': '/docs/checks', '/badges': '/docs/badges' }

/** A verdict URL whose address, id or netlist id is malformed can never resolve: answer a real 404, not a 200 shell. */
function malformedVerdictPath(path: string): boolean {
  if (/^\/c\/[^/]+\/[^/]+$/.test(path)) return !/^\/c\/0x[0-9a-fA-F]{40}\/\d+$/.test(path)
  if (/^\/n\/[^/]+$/.test(path)) return !/^\/n\/0x[0-9a-fA-F]{64}$/.test(path)
  if (/^\/processors\/[^/]+$/.test(path)) return !/^\/processors\/0x[0-9a-fA-F]{40}$/.test(path)
  return false
}

/** True when the API answers 404 for this circuit URL. Any other answer, or no answer in time, lets the page render. */
async function circuitUnknown(request: NextRequest, path: string): Promise<boolean> {
  const m = /^\/c\/(0x[0-9a-fA-F]{40})\/(\d+)$/.exec(path)
  if (!m) return false
  const origin = process.env.ZHEN_SELF_ORIGIN ?? request.nextUrl.origin
  // Cheap first: the index alone settles circuits it holds and ids far beyond its processor's range.
  try {
    const quick = await fetch(`${origin}/api/v1/circuit-exists?processor=${m[1]}&id=${m[2]}`, { signal: AbortSignal.timeout(1500) })
    if (quick.ok) {
      const j = (await quick.json()) as { indexed: boolean; processorKnown: boolean; nextId: number | null }
      if (j.indexed) return false
      if (j.processorKnown && j.nextId !== null && Number(m[2]) > j.nextId + 10_000) return true
    }
  } catch {
    // fall through to the full check
  }
  // Anything else may be a circuit newer than the snapshot: ask the full check, which also reads the live chain.
  try {
    const res = await fetch(`${origin}/api/v1/check?processor=${m[1]}&id=${m[2]}`, { signal: AbortSignal.timeout(2500) })
    return res.status === 404
  } catch {
    return false
  }
}

/**
 * The site reads a read-only snapshot that changes only when a new deploy ships (and every deploy starts with an empty
 * CDN cache), so pages can sit in the CDN for a long time. Without this header Next marks every page `no-store` and each
 * view runs a function. Long: pages that only read the snapshot. Short: pages with live chain or ledger reads.
 */
const CACHE_LONG = 'public, s-maxage=3600, stale-while-revalidate=86400'
const CACHE_SHORT = 'public, s-maxage=300, stale-while-revalidate=3600'

/**
 * Vercel replaces the Cache-Control Next sets on a dynamic page with `no-store`, so the CDN gets its own header, which
 * Vercel reads first and never sends to browsers. Other hosts read Cache-Control.
 */
function cacheFor(response: NextResponse, value: string): void {
  response.headers.set('Cache-Control', value)
  response.headers.set('Vercel-CDN-Cache-Control', value)
}

function pageCache(path: string, search: string): string | undefined {
  if (path === '/check' && search) return undefined // a check query redirects to its verdict; nothing to cache
  if (/^\/(status|usage|badges|pricing|a\/[^/]+)$/.test(path)) return CACHE_SHORT
  if (/^\/(docs(\/[^/]+)?|security|terms|privacy|legal|app|check|watch|processors(\/[^/]+)?|pod(\/[^/]+)?|c\/[^/]+\/[^/]+|n\/[^/]+)?$/.test(path)) return CACHE_LONG
  return undefined
}

/**
 * Chinese pages live under /zh. They are rewritten to the same routes as English, with the language in a request
 * header that lib/i18n.ts reads. Both headers are always overwritten, so a client cannot set them.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl
  const zh = pathname === '/zh' || pathname.startsWith('/zh/')
  const stripped = zh ? pathname.slice(3) || '/' : pathname
  // Behind the Cloudflare Worker (ZHEN_SELF_ORIGIN is set only there) the visitor's host arrives in x-forwarded-host.
  const rawHost = (process.env.ZHEN_SELF_ORIGIN ? request.headers.get('x-forwarded-host') : null) ?? request.headers.get('host') ?? ''
  const host = rawHost.toLowerCase().replace(/:\d+$/, '')
  const path = stripped === '/' ? (SECTION_HOSTS[host] ?? '/') : ((host === 'docs.usezhen.xyz' ? DOC_ALIASES[stripped] : undefined) ?? stripped)
  // Each section has one address: on the production domains, a path that belongs to another host gets a permanent
  // redirect there, keeping the path, query and language (lib/hosts.ts maps paths to subdomains).
  if (host === ROOT_HOST || host.endsWith(`.${ROOT_HOST}`)) {
    const want = sectionOf(path)
    const here = host === ROOT_HOST ? undefined : host.slice(0, -(ROOT_HOST.length + 1))
    if (want && want !== here) return NextResponse.redirect(siteLink(zh ? 'zh' : 'en', `${path}${search}`), 301)
  }
  if (malformedVerdictPath(path)) {
    const bad = NextResponse.rewrite(new URL('/not-found-invalid', request.url), { status: 404 })
    cacheFor(bad, CACHE_LONG) // a malformed address never becomes valid
    return bad
  }
  if (!request.headers.has('rsc') && !request.headers.has('next-router-state-tree') && (await circuitUnknown(request, path))) {
    const unknown = NextResponse.rewrite(new URL('/not-found-invalid', request.url), { status: 404 })
    cacheFor(unknown, CACHE_SHORT) // may exist once the next snapshot or the chain has it
    return unknown
  }
  const headers = new Headers(request.headers)
  headers.set('x-zhen-lang', zh ? 'zh' : 'en')
  headers.set('x-zhen-path', `${path}${search}`)
  const isPageLoad = !request.headers.has('rsc') && !request.headers.has('next-router-state-tree')
  if (path === '/check' && request.nextUrl.searchParams.get('q') && isPageLoad && !request.nextUrl.searchParams.has('shown')) {
    // A shared check link opened as a page: resolve it in a route handler that answers with a real 307
    // (see app/api/check-go). In-app navigations keep the page's own redirect.
    return NextResponse.rewrite(new URL(`/api/check-go${search}`, request.url), { request: { headers } })
  }
  const cache = request.method === 'GET' || request.method === 'HEAD' ? pageCache(path, search) : undefined
  const response =
    !zh && path === pathname
      ? NextResponse.next({ request: { headers } })
      : NextResponse.rewrite(new URL(`${path}${search}`, request.url), { request: { headers } })
  if (cache) cacheFor(response, cache)
  return response
}

export const config = {
  matcher: ['/((?!api/|_next/|assets/|\\.well-known/|favicon\\.svg|share\\.jpg|robots\\.txt|sitemap\\.xml|openapi\\.json|llms\\.txt).*)'],
}

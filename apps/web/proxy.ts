import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { ROOT_HOST, sectionOf, siteLink } from './lib/hosts'

/** Subdomains whose front page is one section of the site; every other path is served as usual. */
const SECTION_HOSTS: Readonly<Record<string, string>> = {
  'docs.usezhen.xyz': '/docs',
  'status.usezhen.xyz': '/status',
  'app.usezhen.xyz': '/app',
}

/**
 * Chinese pages live under /zh. They are rewritten to the same routes as English, with the language in a request
 * header that lib/i18n.ts reads. Both headers are always overwritten, so a client cannot set them.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl
  const zh = pathname === '/zh' || pathname.startsWith('/zh/')
  const stripped = zh ? pathname.slice(3) || '/' : pathname
  const host = (request.headers.get('host') ?? '').toLowerCase().replace(/:\d+$/, '')
  const path = stripped === '/' ? (SECTION_HOSTS[host] ?? '/') : stripped
  // Each section has one address: on the production domains, a path that belongs to another host gets a permanent
  // redirect there, keeping the path, query and language (lib/hosts.ts maps paths to subdomains).
  if (host === ROOT_HOST || host.endsWith(`.${ROOT_HOST}`)) {
    const want = sectionOf(path)
    const here = host === ROOT_HOST ? undefined : host.slice(0, -(ROOT_HOST.length + 1))
    if (want && want !== here) return NextResponse.redirect(siteLink(zh ? 'zh' : 'en', `${path}${search}`), 301)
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
  if (!zh && path === pathname) return NextResponse.next({ request: { headers } })
  const url = new URL(`${path}${search}`, request.url)
  return NextResponse.rewrite(url, { request: { headers } })
}

export const config = {
  matcher: ['/((?!api/|_next/|assets/|\\.well-known/|favicon\\.svg|share\\.jpg|robots\\.txt|sitemap\\.xml|openapi\\.json|llms\\.txt).*)'],
}

import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/**
 * Chinese pages live under /zh. They are rewritten to the same routes as English, with the language in a request
 * header that lib/i18n.ts reads. Both headers are always overwritten, so a client cannot set them.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl
  const zh = pathname === '/zh' || pathname.startsWith('/zh/')
  const path = zh ? pathname.slice(3) || '/' : pathname
  const headers = new Headers(request.headers)
  headers.set('x-zhen-lang', zh ? 'zh' : 'en')
  headers.set('x-zhen-path', `${path}${search}`)
  if (!zh) return NextResponse.next({ request: { headers } })
  const url = request.nextUrl.clone()
  url.pathname = path
  return NextResponse.rewrite(url, { request: { headers } })
}

export const config = {
  matcher: ['/((?!api/|_next/|assets/|\\.well-known/|favicon\\.svg|share\\.jpg|robots\\.txt|sitemap\\.xml|openapi\\.json|llms\\.txt).*)'],
}

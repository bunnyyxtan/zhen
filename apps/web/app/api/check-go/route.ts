import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { localize } from '@/lib/lang'
import { resolveSearch } from '@/lib/search'
import { pathFor } from '@/lib/public-verdict'

export const dynamic = 'force-dynamic'

/**
 * proxy.ts sends a shared /check?q=… link here so it gets a real 307 to the verdict page. The page itself streams,
 * so a redirect from it arrives as a one-second meta refresh after the skeleton. A query that does not resolve goes
 * back to /check with `shown=1`, which proxy.ts lets through, so the page can show the error under the form.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const params = request.nextUrl.searchParams
  // proxy.ts sets this header from the /zh prefix. A direct call can only choose which language the redirect uses.
  const lang = request.headers.get('x-zhen-lang') === 'zh' ? 'zh' : 'en'
  const q = (params.get('q') ?? '').slice(0, 200)
  const found = q ? await resolveSearch(q).catch(() => undefined) : undefined
  // A single match opens its page; a pick list or a message is shown by /check itself (shown=1 lets it through).
  const to =
    found?.kind === 'subject'
      ? localize(lang, pathFor(found.subject))
      : localize(lang, `/check?${new URLSearchParams({ q, shown: '1' }).toString()}`)
  // Behind the Cloudflare Worker request.url is the container's own address (0.0.0.0:3000); the visitor's host is in x-forwarded-host.
  const forwarded = process.env.ZHEN_SELF_ORIGIN ? request.headers.get('x-forwarded-host') : null
  const base = forwarded ? `${request.headers.get('x-forwarded-proto') ?? 'https'}://${forwarded}` : request.url
  return NextResponse.redirect(new URL(to, base), 307)
}

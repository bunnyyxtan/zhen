import { NextResponse } from 'next/server'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { resolveSearch } from '@/lib/search'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

/** What a watch target looks like for a page link: 0x…#id for a circuit, the 0x… address for a processor. */
function targetFromHref(href: string): string | undefined {
  const circuit = /^\/c\/(0x[0-9a-f]{40})\/(\d+)$/i.exec(href)
  if (circuit) return `${circuit[1]!.toLowerCase()}#${circuit[2]}`
  const processor = /^\/processors\/(0x[0-9a-f]{40})$/i.exec(href)
  return processor ? processor[1]!.toLowerCase() : undefined
}

/**
 * GET /api/v1/search?q=… resolves what a person typed (1056, #1056, a processor name, a pasted link) the way the check
 * box does: one watchable target, a short list to pick from, or a message. Used by the watchlist to validate before saving.
 */
export async function GET(req: Request): Promise<NextResponse> {
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 300)
  const found = await resolveSearch(q).catch(() => undefined)
  if (!found) return NextResponse.json({ ok: false, error: 'Search is unavailable right now. Try again.' }, { status: 503, headers: MACHINE_CORS_HEADERS })
  if (found.kind === 'error') return NextResponse.json({ ok: true, kind: 'error', message: found.message }, { headers: MACHINE_CORS_HEADERS })
  if (found.kind === 'pick') {
    const options = found.options.flatMap((o) => {
      const target = targetFromHref(o.href)
      return target ? [{ target, label: o.label, sub: o.sub }] : []
    })
    return NextResponse.json({ ok: true, kind: 'pick', title: found.title, options }, { headers: MACHINE_CORS_HEADERS })
  }
  const s = found.subject
  if (s.kind === 'circuit') return NextResponse.json({ ok: true, kind: 'target', target: `${s.processor.toLowerCase()}#${s.id}`, label: `#${s.id}` }, { headers: MACHINE_CORS_HEADERS })
  if (s.kind === 'processor') return NextResponse.json({ ok: true, kind: 'target', target: s.address.toLowerCase(), label: s.address }, { headers: MACHINE_CORS_HEADERS })
  return NextResponse.json({ ok: true, kind: 'error', message: 'A netlist cannot be watched. Watch one of its circuits instead.' }, { headers: MACHINE_CORS_HEADERS })
}

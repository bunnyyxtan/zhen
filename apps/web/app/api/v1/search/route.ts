import { NextResponse } from 'next/server'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { pathFor } from '@/lib/public-verdict'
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
  const sp = new URL(req.url).searchParams
  // ?targets=a,b,c: the one canonical spelling of each watch target (a circuit is always 0x<processor>#<id>), so the
  // watchlist can tell that 1056.2.323 and 0x87bf…#1056 are the same circuit.
  const targets = sp.get('targets')
  if (targets !== null) {
    const map: Record<string, string> = {}
    for (const raw of targets.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 20)) {
      const plain = raw.toLowerCase().replace(/\s*#\s*/, '#')
      map[raw.toLowerCase()] = plain
      if (/^\d{1,10}\.2\.\d{1,6}$/.test(raw)) {
        const found = await resolveSearch(raw).catch(() => undefined)
        if (found?.kind === 'subject' && found.subject.kind === 'circuit') map[raw.toLowerCase()] = `${found.subject.processor.toLowerCase()}#${found.subject.id}`
      }
    }
    return NextResponse.json({ ok: true, map }, { headers: MACHINE_CORS_HEADERS })
  }
  const q = (sp.get('q') ?? '').slice(0, 300)
  const found = await resolveSearch(q).catch(() => undefined)
  if (!found) return NextResponse.json({ ok: false, error: 'Search is unavailable right now. Try again.' }, { status: 503, headers: MACHINE_CORS_HEADERS })
  if (found.kind === 'error') return NextResponse.json({ ok: true, kind: 'error', message: found.message }, { headers: MACHINE_CORS_HEADERS })
  if (found.kind === 'pick') {
    const options = found.options.flatMap((o) => {
      const target = targetFromHref(o.href)
      return target ? [{ target, label: o.label, sub: o.sub, href: o.href }] : []
    })
    return NextResponse.json({ ok: true, kind: 'pick', title: found.title, options }, { headers: MACHINE_CORS_HEADERS })
  }
  const s = found.subject
  if (s.kind === 'circuit') return NextResponse.json({ ok: true, kind: 'target', target: `${s.processor.toLowerCase()}#${s.id}`, label: `#${s.id}`, href: pathFor(s) }, { headers: MACHINE_CORS_HEADERS })
  if (s.kind === 'processor') return NextResponse.json({ ok: true, kind: 'target', target: s.address.toLowerCase(), label: s.address, href: pathFor(s) }, { headers: MACHINE_CORS_HEADERS })
  return NextResponse.json({ ok: true, kind: 'netlist', message: 'A netlist cannot be watched. Watch one of its circuits instead.', href: pathFor(s) }, { headers: MACHINE_CORS_HEADERS })
}

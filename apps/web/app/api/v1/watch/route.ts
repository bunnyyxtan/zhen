import { NextResponse } from 'next/server'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { indexDb } from '@/lib/index-db'
import { evaluateWatchlist, renderWatchRss } from '@/lib/watchlist'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function GET(req: Request): Promise<Response> {
  const sp = new URL(req.url).searchParams
  const rawTargets = sp.get('targets') ?? ''
  const address = sp.get('address')
  const format = sp.get('format') === 'rss' ? 'rss' : 'json'

  const targets = rawTargets
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  if (address && /^0x[0-9a-fA-F]{40}$/.test(address)) {
    const a = address.toLowerCase()
    const rows = indexDb()
      .prepare('SELECT processor, id FROM circuits WHERE owner = ? AND missing IS NULL ORDER BY indexed_block DESC LIMIT 15')
      .all(a) as { processor: string; id: number }[]
    for (const r of rows) targets.push(`${r.processor}#${r.id}`)
    targets.push(`address:${a}`)
  }

  if (targets.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Provide ?targets=80.2.323,1056.2.323,task:100 or ?address=0x...' },
      { status: 400, headers: MACHINE_CORS_HEADERS },
    )
  }

  const report = await evaluateWatchlist(targets)
  if (rawTargets.trim() && !address && report.items.length === 0) {
    return NextResponse.json(
      { ok: false, error: `No recognised target in "${rawTargets.slice(0, 80)}". Use 80.2.323, task:100 or a 0x address.` },
      { status: 400, headers: MACHINE_CORS_HEADERS },
    )
  }
  if (format === 'rss') {
    const xml = renderWatchRss(report, targets.join(','))
    return new Response(xml, {
      headers: {
        ...MACHINE_CORS_HEADERS,
        'content-type': 'application/rss+xml; charset=utf-8',
        'cache-control': 'public, max-age=60',
      },
    })
  }

  return NextResponse.json({ ok: true, ...report }, { headers: MACHINE_CORS_HEADERS })
}

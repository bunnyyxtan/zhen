import type { Subject } from '@zhen/indexer'
import type { Address } from 'viem'
import { circuitSubject, processorSubject } from '@/lib/badge-typed'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { parseSubjectLive } from '@/lib/live-chain'
import { badgeFreshness, currentLevel } from '@/lib/badge-freshness'
import { readBadge } from '@/lib/registry'
import { isAddress } from '@/lib/subject'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

function renderSvg(status: string, fill: string, ink: string): string {
  const leftW = 54
  const rightW = Math.max(78, status.length * 7 + 20)
  const w = leftW + rightW
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="24" viewBox="0 0 ${w} 24" role="img" aria-label="Zhen: ${esc(status)}">
  <rect width="${w}" height="24" rx="5" fill="${fill}" stroke="#000000" stroke-opacity=".12"/>
  <rect width="${leftW}" height="24" rx="5" fill="#000000"/>
  <rect x="${leftW - 5}" width="5" height="24" fill="#000000"/>
  <text x="${leftW / 2}" y="16" fill="#FFFFFF" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="11" font-weight="600" text-anchor="middle">ZHEN</text>
  <text x="${leftW + rightW / 2}" y="16" fill="${ink}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="11" font-weight="500" text-anchor="middle">${esc(status)}</text>
</svg>`
}

/** Live SVG shield for ZhenRegistry seller badges: GET /api/v1/badge/svg?processor=0x…[&id=N] | ?name=1961.2.323. */
export async function GET(req: Request): Promise<Response> {
  const sp = new URL(req.url).searchParams
  let subject
  let checkSubject: Subject
  if (sp.has('name')) {
    const parsed = await parseSubjectLive(sp)
    if (typeof parsed === 'string' || parsed.kind !== 'circuit') {
      return new Response(typeof parsed === 'string' ? parsed : 'name must refer to a circuit', { status: 400 })
    }
    subject = circuitSubject(parsed.processor as Address, parsed.id)
    checkSubject = { kind: 'circuit', processor: parsed.processor, id: parsed.id }
  } else {
    const processor = sp.get('processor')
    const idRaw = sp.get('id')
    if (!isAddress(processor)) return new Response('processor must be a 0x address', { status: 400 })
    if (idRaw !== null && (!/^\d{1,10}$/.test(idRaw) || Number(idRaw) < 1)) {
      return new Response('id must be a positive integer', { status: 400 })
    }
    subject = idRaw !== null ? circuitSubject(processor as Address, Number(idRaw)) : processorSubject(processor as Address)
    checkSubject = idRaw !== null ? { kind: 'circuit', processor: processor.toLowerCase(), id: Number(idRaw) } : { kind: 'processor', address: processor.toLowerCase() }
  }
  const badge = await readBadge(subject)

  let svg: string
  if (badge === undefined) svg = renderSvg('Unread', '#F4F4F5', '#52525B')
  else if (badge === null) svg = renderSvg('No badge', '#F4F4F5', '#52525B')
  else if (badge.revoked) svg = renderSvg('Revoked', '#FFF1EE', '#B31D00')
  else if (!badge.active) svg = renderSvg('Lapsed', '#F4F4F5', '#52525B')
  else if (badgeFreshness(badge.level, currentLevel(checkSubject)) === 'stale') {
    const now = currentLevel(checkSubject)
    svg = renderSvg(`Stale: now ${now === 'danger' ? 'Issues' : 'Caution'}`, '#FFF7E0', '#8A5A00')
  } else svg = renderSvg(`On X Layer #${badge.checkedAtBlock.toLocaleString('en-US')}`, '#F4F4F5', '#000000')

  return new Response(svg, {
    headers: { ...MACHINE_CORS_HEADERS, 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=60' },
  })
}

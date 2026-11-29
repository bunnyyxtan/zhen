import { NextResponse } from 'next/server'
import { MACHINE_CORS_HEADERS } from '@/lib/cors'
import { indexDb } from '@/lib/index-db'

export const runtime = 'nodejs'

/** Index-only lookup (no live RPC): is this circuit in the snapshot, and how far does its processor's id range reach. */
export async function GET(req: Request): Promise<NextResponse> {
  const sp = new URL(req.url).searchParams
  const processor = (sp.get('processor') ?? '').toLowerCase()
  const id = Number(sp.get('id'))
  if (!/^0x[0-9a-f]{40}$/.test(processor) || !Number.isInteger(id) || id < 1) {
    return NextResponse.json({ ok: false, error: 'processor (0x address) and id (integer >= 1) are required' }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }
  const db = indexDb()
  const circuit = db.prepare('SELECT 1 AS x FROM circuits WHERE processor = ? AND id = ?').get(processor, id)
  const proc = db.prepare('SELECT next_id AS nextId FROM processors WHERE address = ?').get(processor) as { nextId: number } | undefined
  return NextResponse.json(
    { ok: true, indexed: Boolean(circuit), processorKnown: Boolean(proc), nextId: proc ? Number(proc.nextId) : null },
    { headers: { ...MACHINE_CORS_HEADERS, 'cache-control': 'public, s-maxage=300, stale-while-revalidate=3600' } },
  )
}

import { NextResponse } from 'next/server'
import { NotIndexedError } from '@zhen/indexer'
import { parseSubjectLive, publicCheckLive } from '@/lib/live-chain'

export const runtime = 'nodejs'

export async function GET(req: Request): Promise<NextResponse> {
  const subject = await parseSubjectLive(new URL(req.url).searchParams)
  if (typeof subject === 'string') return NextResponse.json({ ok: false, error: subject }, { status: 400 })
  try {
    const res = await publicCheckLive(subject)
    return NextResponse.json({ ok: true, verdict: res.verdict, live: res.live })
  } catch (e) {
    if (e instanceof NotIndexedError) return NextResponse.json({ ok: false, error: e.message }, { status: 404 })
    console.error('check failed', e)
    return NextResponse.json({ ok: false, error: 'check failed' }, { status: 500 })
  }
}

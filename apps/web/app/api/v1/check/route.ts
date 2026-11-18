import { NextResponse } from 'next/server'
import { check, NotIndexedError } from '@zhen/indexer'
import { indexDb } from '@/lib/index-db'
import { parseSubject } from '@/lib/subject'

export const runtime = 'nodejs'

export function GET(req: Request): NextResponse {
  const subject = parseSubject(new URL(req.url).searchParams)
  if (typeof subject === 'string') return NextResponse.json({ ok: false, error: subject }, { status: 400 })
  try {
    return NextResponse.json({ ok: true, verdict: check(indexDb(), subject) })
  } catch (e) {
    if (e instanceof NotIndexedError) return NextResponse.json({ ok: false, error: e.message }, { status: 404 })
    console.error('check failed', e)
    return NextResponse.json({ ok: false, error: 'check failed' }, { status: 500 })
  }
}

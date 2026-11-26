import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getLaunchSwitch, setLaunchSwitch } from '@/lib/launch-switch'

export const runtime = 'nodejs'

const WINDOW_MS = 60_000
const MAX_ADMIN_ATTEMPTS = 10
const attempts = new Map<string, number[]>()

function adminRateLimited(ip: string, now = Date.now()): boolean {
  if (attempts.size > 2000) attempts.clear()
  const recent = (attempts.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= MAX_ADMIN_ATTEMPTS) {
    attempts.set(ip, recent)
    return true
  }
  attempts.set(ip, [...recent, now])
  return false
}

function authorized(req: Request): boolean {
  const expected = process.env.ZHEN_ADMIN_TOKEN
  if (!expected || expected.length < 16) return false
  const header = req.headers.get('authorization') ?? ''
  if (!header.startsWith('Bearer ')) return false
  const got = header.slice(7)
  const a = Buffer.from(got, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function GET(): Promise<NextResponse> {
  const state = await getLaunchSwitch()
  return NextResponse.json({ ok: true, ...state })
}

export async function POST(req: Request): Promise<NextResponse> {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  if (adminRateLimited(ip)) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 })
  }
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 })
  }
  const enabled = (body as { paymentsEnabled?: unknown } | null)?.paymentsEnabled
  if (typeof enabled !== 'boolean') {
    return NextResponse.json({ ok: false, error: 'paymentsEnabled must be a boolean' }, { status: 400 })
  }
  const state = await setLaunchSwitch(enabled)
  return NextResponse.json({ ok: true, ...state })
}

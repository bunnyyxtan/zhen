import { NextResponse } from 'next/server'
import { timingSafeTokenEqual } from '@/lib/alert-store'
import { runAlertsSweep } from '@/lib/alerts'
import { buildSyntheticTestAlert } from '@/lib/telegram'

export const runtime = 'nodejs'

function isAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) return false
  const auth = req.headers.get('authorization')
  const bearer = auth && auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : null
  const headerSecret = req.headers.get('x-cron-secret')?.trim() ?? null
  return timingSafeTokenEqual(bearer ?? headerSecret, secret)
}

export async function GET(req: Request): Promise<NextResponse> {
  if (!isAuthorized(req)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  const result = await runAlertsSweep()
  return NextResponse.json(result)
}

export async function POST(req: Request): Promise<NextResponse> {
  if (!isAuthorized(req)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  let body: { testAlert?: boolean; target?: string; seedKey?: string; forceRetries?: boolean } = {}
  try {
    body = (await req.json()) as { testAlert?: boolean; target?: string; seedKey?: string; forceRetries?: boolean }
  } catch {
    // Empty body is valid for scheduled QStash POST triggers.
  }

  const simulatedAlerts = body.testAlert
    ? [buildSyntheticTestAlert(body.target ?? '80.2.323', body.seedKey)]
    : undefined

  const result = await runAlertsSweep({
    simulatedAlerts,
    ignoreQuiet: Boolean(body.testAlert),
    forceRetries: Boolean(body.forceRetries),
  })
  return NextResponse.json(result)
}

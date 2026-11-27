import { NextResponse } from 'next/server'
import { MAX_WATCHES_PER_CHAT, checkRateLimit, createShortStartCode } from '@/lib/alert-store'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { getBotUsername } from '@/lib/telegram'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function POST(req: Request): Promise<NextResponse> {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  if (await checkRateLimit('alerts-link', ip, 20)) {
    return NextResponse.json({ ok: false, error: 'Rate limit exceeded' }, { status: 429, headers: MACHINE_CORS_HEADERS })
  }

  let body: { targets?: unknown }
  try {
    body = (await req.json()) as { targets?: unknown }
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }

  const rawTargets = Array.isArray(body.targets)
    ? body.targets.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim())
    : []

  if (rawTargets.length === 0) {
    return NextResponse.json({ ok: false, error: 'Provide non-empty targets array' }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }

  const targets = [...new Set(rawTargets)].slice(0, MAX_WATCHES_PER_CHAT)
  const [code, botUsername] = await Promise.all([createShortStartCode(targets), getBotUsername()])

  return NextResponse.json(
    {
      ok: true,
      code,
      botUsername,
      url: botUsername ? `https://t.me/${botUsername}?start=${code}` : null,
      command: `/start ${code}`,
      count: targets.length,
    },
    { headers: MACHINE_CORS_HEADERS },
  )
}

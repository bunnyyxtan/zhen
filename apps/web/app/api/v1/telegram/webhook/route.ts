import { NextResponse } from 'next/server'
import { timingSafeTokenEqual } from '@/lib/alert-store'
import { handleTelegramUpdate } from '@/lib/telegram'
import type { TelegramUpdate } from '@/lib/telegram'

export const runtime = 'nodejs'

export async function POST(req: Request): Promise<NextResponse> {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET?.trim()
  const provided = req.headers.get('x-telegram-bot-api-secret-token')

  if (!expected || !timingSafeTokenEqual(provided, expected)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  let update: TelegramUpdate
  try {
    update = (await req.json()) as TelegramUpdate
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
  }

  try {
    const res = await handleTelegramUpdate(update)
    return NextResponse.json(res)
  } catch {
    return NextResponse.json({ ok: false, error: 'Failed to process update' }, { status: 500 })
  }
}

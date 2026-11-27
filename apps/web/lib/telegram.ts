import 'server-only'
import {
  MAX_WATCHES_PER_CHAT,
  checkRateLimit,
  getTelegramChat,
  resolveShortStartCode,
  saveTelegramChat,
  seedBaselineSeenEvents,
} from './alert-store'
import type { TelegramChatSub, WatchTargetItem } from './alert-store'
import { siteBaseUrl } from './share'
import { hasRedis, redisCmd } from './upstash'
import { evaluateWatchlist, resolveWatchTargetInput, stableAlertId } from './watchlist'
import type { WatchAlert } from './watchlist'

export interface TelegramUpdate {
  update_id?: number
  message?: {
    message_id?: number
    chat?: { id: number | string; type?: string; username?: string }
    from?: { id?: number; username?: string }
    text?: string
  }
}

let cachedBotUsername: { at: number; username: string | null } | undefined

function tgToken(): string | null {
  const t = process.env.TELEGRAM_BOT_TOKEN?.trim()
  return t && t.length > 10 ? t : null
}

function tgApiBase(): string {
  return (process.env.ZHEN_TELEGRAM_API_BASE?.trim() || 'https://api.telegram.org').replace(/\/+$/, '')
}

export function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function shortAddr(a: string | null | undefined): string {
  if (!a) return '-'
  if (a.length <= 14) return a
  return `${a.slice(0, 6)}..${a.slice(-4)}`
}

export async function getBotUsername(): Promise<string | null> {
  const fromEnv = process.env.ZHEN_TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '')
  if (fromEnv) return fromEnv

  if (cachedBotUsername && Date.now() - cachedBotUsername.at < 3600_000) {
    return cachedBotUsername.username
  }

  if (hasRedis()) {
    const cached = await redisCmd<string>('GET', 'zhen:tg:bot_username')
    if (cached) {
      cachedBotUsername = { at: Date.now(), username: cached }
      return cached
    }
  }

  const token = tgToken()
  if (!token) return null

  try {
    const res = await fetch(`${tgApiBase()}/bot${token}/getMe`, {
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { ok?: boolean; result?: { username?: string } }
    const username = body.ok && body.result?.username ? body.result.username : null
    cachedBotUsername = { at: Date.now(), username }
    if (username && hasRedis()) {
      await redisCmd('SET', 'zhen:tg:bot_username', username, 'EX', 3600)
    }
    return username
  } catch {
    return null
  }
}

export async function sendTelegramMessage(chatId: string, html: string): Promise<{ ok: boolean; error?: string }> {
  const token = tgToken()
  if (!token) return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured' }
  try {
    const res = await fetch(`${tgApiBase()}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: html,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return { ok: false, error: `Telegram HTTP ${res.status}` }
    const body = (await res.json()) as { ok?: boolean; description?: string }
    return body.ok ? { ok: true } : { ok: false, error: body.description ?? 'Telegram API error' }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Telegram request failed' }
  }
}

const KIND_LABEL: Record<WatchAlert['kind'], string> = {
  duplicate: 'Duplicate Netlist',
  'pod-rank': 'PoD Rank Change',
  impersonator: 'Look-alike Processor',
  'live-mint': 'Live TapeOut Mint',
  badge: 'Badge Status',
}

/** Short Telegram alert: 1 sentence of why, side-by-side comparison, and 1 link to full details. */
export function formatTelegramAlertHtml(alert: WatchAlert): string {
  const prefix = alert.test ? '[TEST] ' : ''
  const kind = KIND_LABEL[alert.kind] ?? 'Watchlist Alert'
  const pad = (s: string, w = 22): string => (s.length > w ? `${s.slice(0, w - 1)}…` : s.padEnd(w, ' '))

  const lBlock = alert.left.block != null ? `blk ${alert.left.block.toLocaleString('en-US')}` : 'snapshot'
  const rBlock = alert.right.block != null ? `blk ${alert.right.block.toLocaleString('en-US')}` : 'live'

  const rows = [
    `${pad('Watched')} | ${pad('Flagged')}`,
    `${pad('-------')} | ${pad('-------')}`,
    `${pad(alert.left.label)} | ${pad(alert.right.label)}`,
    `${pad(alert.left.ref)} | ${pad(alert.right.ref)}`,
    `${pad(alert.left.metric)} | ${pad(alert.right.metric)}`,
    `${pad(lBlock)} | ${pad(rBlock)}`,
  ]
  if (alert.left.actor || alert.right.actor) {
    rows.push(`${pad(shortAddr(alert.left.actor))} | ${pad(shortAddr(alert.right.actor))}`)
  }

  return [
    `<b>${escHtml(`${prefix}Zhen Alert · ${kind}`)}</b>`,
    escHtml(alert.why),
    `<pre>${escHtml(rows.join('\n'))}</pre>`,
    `<a href="${escHtml(alert.url)}">Open full reading on Zhen</a>`,
  ].join('\n\n')
}

export function formatTelegramDigestHtml(alerts: readonly WatchAlert[]): string {
  const lines = [`<b>Zhen Daily Digest (${alerts.length} alert${alerts.length === 1 ? '' : 's'})</b>`]
  for (const a of alerts.slice(0, 8)) {
    lines.push(
      `• <b>${escHtml(a.left.label)}</b> vs <b>${escHtml(a.right.label)}</b>\n${escHtml(a.why)}\n<a href="${escHtml(a.url)}">View on Zhen</a>`,
    )
  }
  return lines.join('\n\n')
}

export function buildSyntheticTestAlert(targetRaw = '80.2.323', seedKey?: string): WatchAlert {
  const base = siteBaseUrl()
  const clean = targetRaw.trim() || '80.2.323'
  const href = '/c/0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6/80'
  const id = seedKey
    ? stableAlertId('duplicate', clean, `test-${seedKey}`)
    : `ev_test_${Date.now().toString(36)}`
  return {
    id,
    kind: 'duplicate',
    severity: 'caution',
    target: clean,
    title: `[TEST] Simulated look-alike circuit detected for ${clean}`,
    why: `Simulated test alert: a newly minted look-alike circuit #999901 shares the exact netlist bytes of ${clean}.`,
    detail: 'Synthetic test event triggered on purpose to verify Telegram and webhook delivery end-to-end.',
    left: {
      role: 'watched',
      label: clean === '80.2.323' ? 'FAB-Genisis #80' : clean,
      ref: clean,
      block: 48201100,
      metric: '327 gates',
      actorLabel: 'Holder',
      actor: '0x1111111111111111111111111111111111111111',
      href,
    },
    right: {
      role: 'matched',
      label: 'Look-alike #999901',
      ref: '999901.2.323',
      block: 51990420,
      metric: '327 gates (same)',
      actorLabel: 'Holder',
      actor: '0x9999999999999999999999999999999999999999',
      href,
    },
    href,
    url: `${base}${href}`,
    block: 51990420,
    test: true,
  }
}

function emptyChat(chatId: string, username?: string | null): TelegramChatSub {
  const now = new Date().toISOString()
  return {
    chatId,
    username: username ?? null,
    targets: [],
    quietHours: null,
    digest: 'instant',
    lastDigestDate: null,
    createdAt: now,
    updatedAt: now,
  }
}

async function addTargetsToChat(chat: TelegramChatSub, rawTargets: readonly string[]): Promise<{
  chat: TelegramChatSub
  added: WatchTargetItem[]
  skippedCap: number
  invalid: string[]
}> {
  const nextTargets = [...chat.targets]
  const added: WatchTargetItem[] = []
  const invalid: string[] = []
  let skippedCap = 0

  for (const raw of rawTargets) {
    const resolved = await resolveWatchTargetInput(raw)
    if (!resolved) {
      invalid.push(raw)
      continue
    }
    if (nextTargets.some((t) => t.target.toLowerCase() === resolved.target.toLowerCase())) {
      continue
    }
    if (nextTargets.length >= MAX_WATCHES_PER_CHAT) {
      skippedCap += 1
      continue
    }
    const item: WatchTargetItem = {
      target: resolved.target,
      label: resolved.label,
      kind: resolved.kind,
      addedAt: new Date().toISOString(),
    }
    nextTargets.push(item)
    added.push(item)
  }

  const updated: TelegramChatSub = {
    ...chat,
    targets: nextTargets,
    updatedAt: new Date().toISOString(),
  }
  await saveTelegramChat(updated)

  if (added.length > 0) {
    try {
      const report = await evaluateWatchlist(added.map((a) => a.target))
      await seedBaselineSeenEvents(`tg:${chat.chatId}`, report.alerts.map((a) => a.id))
    } catch {
      // Baseline seeding is best-effort.
    }
  }

  return { chat: updated, added, skippedCap, invalid }
}

const HELP_TEXT = [
  '<b>Zhen Watchlist Bot</b>',
  'Commands:',
  '<code>/watch 1056.2.323</code> — watch a circuit',
  '<code>/watch 0xCreator...</code> — watch a wallet or processor',
  '<code>/watch "FAB-Genisis"</code> — watch a processor or task name',
  '<code>/list</code> — show active watches (cap 10)',
  '<code>/unwatch &lt;target&gt;</code> — remove a watch',
  '<code>/quiet 22-07</code> or <code>/quiet off</code> — UTC quiet hours',
  '<code>/digest daily</code> or <code>/digest instant</code> — delivery mode',
  '<code>/test</code> — send a simulated look-alike alert right now',
].join('\n')

export async function handleTelegramUpdate(update: TelegramUpdate): Promise<{ ok: boolean; action: string }> {
  const msg = update.message
  if (!msg?.chat?.id || !msg.text) return { ok: true, action: 'ignored' }

  const chatId = String(msg.chat.id)
  const username = msg.from?.username ?? msg.chat.username ?? null
  const text = msg.text.trim()

  if (await checkRateLimit('tg-cmd', chatId, 12)) {
    await sendTelegramMessage(chatId, 'Rate limit reached (12 commands/min). Please wait a moment.')
    return { ok: true, action: 'rate-limited' }
  }

  const [cmdRaw, ...rest] = text.split(/\s+/)
  const cmd = (cmdRaw ?? '').split('@')[0]!.toLowerCase()
  const arg = rest.join(' ').trim()

  let chat = (await getTelegramChat(chatId)) ?? emptyChat(chatId, username)
  if (username && chat.username !== username) {
    chat = { ...chat, username }
  }

  if (cmd === '/start') {
    if (!arg) {
      await saveTelegramChat(chat)
      await sendTelegramMessage(
        chatId,
        `${HELP_TEXT}\n\nOpen <a href="${escHtml(`${siteBaseUrl()}/watch`)}">usezhen.xyz/watch</a> or tap <b>Get alerts</b> on any circuit page.`,
      )
      return { ok: true, action: 'start-welcome' }
    }

    const targets = await resolveShortStartCode(arg)
    if (!targets || targets.length === 0) {
      await sendTelegramMessage(chatId, 'That link expired or is unknown. Tap <b>Get alerts</b> on Zhen again or send <code>/watch 1056.2.323</code>.')
      return { ok: true, action: 'start-invalid-code' }
    }

    const res = await addTargetsToChat(chat, targets)
    const headline =
      res.added.length > 0
        ? `Added ${res.added.map((t) => `<code>${escHtml(t.target)}</code>`).join(', ')}, now watching <b>${res.chat.targets.length}/${MAX_WATCHES_PER_CHAT}</b>.`
        : `Already watching ${targets.map((t) => `<code>${escHtml(t)}</code>`).join(', ')}, now watching <b>${res.chat.targets.length}/${MAX_WATCHES_PER_CHAT}</b>.`
    const lines = [
      headline,
      ...res.chat.targets.map((t) => `• <code>${escHtml(t.target)}</code> (${escHtml(t.label)})`),
    ]
    if (res.skippedCap > 0) lines.push(`Skipped ${res.skippedCap} item(s) due to the ${MAX_WATCHES_PER_CHAT}-watch free cap.`)
    lines.push('Send <code>/test</code> anytime to preview an alert.')
    await sendTelegramMessage(chatId, lines.join('\n'))
    return { ok: true, action: 'start-linked' }
  }

  if (cmd === '/watch') {
    if (!arg) {
      await sendTelegramMessage(chatId, 'Give a target: <code>/watch 1056.2.323</code>, <code>/watch 0x...</code>, or <code>/watch "FAB-Genisis"</code>.')
      return { ok: true, action: 'watch-usage' }
    }
    const res = await addTargetsToChat(chat, [arg])
    if (res.invalid.length > 0) {
      await sendTelegramMessage(chatId, `Could not parse <code>${escHtml(arg)}</code>. Try <code>1056.2.323</code>, <code>0x...</code>, or <code>"FAB-Genisis"</code>.`)
      return { ok: true, action: 'watch-invalid' }
    }
    if (res.skippedCap > 0) {
      await sendTelegramMessage(chatId, `Free limit reached (${MAX_WATCHES_PER_CHAT} watches per chat). Remove one with <code>/unwatch &lt;target&gt;</code> first. Pro alerts coming soon.`)
      return { ok: true, action: 'watch-cap' }
    }
    if (res.added.length === 0) {
      await sendTelegramMessage(chatId, `Already watching <code>${escHtml(arg)}</code> (${res.chat.targets.length}/${MAX_WATCHES_PER_CHAT}).`)
      return { ok: true, action: 'watch-exists' }
    }
    const item = res.added[0]!
    await sendTelegramMessage(
      chatId,
      `Watching <b>${escHtml(item.label)}</b> (<code>${escHtml(item.target)}</code>) · ${res.chat.targets.length}/${MAX_WATCHES_PER_CHAT}.\nSend <code>/test</code> to preview an alert.`,
    )
    return { ok: true, action: 'watch-added' }
  }

  if (cmd === '/unwatch') {
    if (!arg) {
      await sendTelegramMessage(chatId, 'Usage: <code>/unwatch 1056.2.323</code>')
      return { ok: true, action: 'unwatch-usage' }
    }
    const resolved = await resolveWatchTargetInput(arg)
    const keys = new Set([arg.toLowerCase(), ...(resolved ? [resolved.target.toLowerCase()] : [])])
    const next = chat.targets.filter((t) => !keys.has(t.target.toLowerCase()))
    if (next.length === chat.targets.length) {
      await sendTelegramMessage(chatId, `<code>${escHtml(arg)}</code> is not in your watchlist.`)
      return { ok: true, action: 'unwatch-miss' }
    }
    await saveTelegramChat({ ...chat, targets: next, updatedAt: new Date().toISOString() })
    await sendTelegramMessage(chatId, `Removed <code>${escHtml(arg)}</code> (${next.length}/${MAX_WATCHES_PER_CHAT} left).`)
    return { ok: true, action: 'unwatch-removed' }
  }

  if (cmd === '/clear') {
    await saveTelegramChat({ ...chat, targets: [], updatedAt: new Date().toISOString() })
    await sendTelegramMessage(chatId, 'Cleared all watches for this chat.')
    return { ok: true, action: 'cleared' }
  }

  if (cmd === '/list') {
    if (chat.targets.length === 0) {
      await sendTelegramMessage(chatId, 'Your watchlist is empty. Add one with <code>/watch 1056.2.323</code>.')
      return { ok: true, action: 'list-empty' }
    }
    const quietText = chat.quietHours
      ? `${String(chat.quietHours.startHourUtc).padStart(2, '0')}:00–${String(chat.quietHours.endHourUtc).padStart(2, '0')}:00 UTC`
      : 'off'
    const lines = [
      `<b>Watched targets (${chat.targets.length}/${MAX_WATCHES_PER_CHAT})</b>`,
      ...chat.targets.map((t, i) => `${i + 1}. <code>${escHtml(t.target)}</code> · ${escHtml(t.label)}`),
      `Quiet hours: <code>${quietText}</code> · Mode: <code>${chat.digest}</code>`,
    ]
    await sendTelegramMessage(chatId, lines.join('\n'))
    return { ok: true, action: 'list' }
  }

  if (cmd === '/quiet') {
    if (arg.toLowerCase() === 'off') {
      await saveTelegramChat({ ...chat, quietHours: null, updatedAt: new Date().toISOString() })
      await sendTelegramMessage(chatId, 'Quiet hours turned off.')
      return { ok: true, action: 'quiet-off' }
    }
    const m = /^(\d{1,2})\s*[-:]\s*(\d{1,2})$/.exec(arg)
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 23) {
      await sendTelegramMessage(chatId, 'Usage: <code>/quiet 22-07</code> (UTC hours 0–23) or <code>/quiet off</code>.')
      return { ok: true, action: 'quiet-usage' }
    }
    const quietHours = { startHourUtc: Number(m[1]), endHourUtc: Number(m[2]) }
    await saveTelegramChat({ ...chat, quietHours, updatedAt: new Date().toISOString() })
    await sendTelegramMessage(
      chatId,
      `Quiet hours set to <code>${String(quietHours.startHourUtc).padStart(2, '0')}:00–${String(quietHours.endHourUtc).padStart(2, '0')}:00 UTC</code>. Alerts queue until quiet hours end.`,
    )
    return { ok: true, action: 'quiet-set' }
  }

  if (cmd === '/digest') {
    if (arg.toLowerCase() !== 'daily' && arg.toLowerCase() !== 'instant') {
      await sendTelegramMessage(chatId, 'Usage: <code>/digest daily</code> or <code>/digest instant</code>.')
      return { ok: true, action: 'digest-usage' }
    }
    const mode = arg.toLowerCase() as 'daily' | 'instant'
    await saveTelegramChat({ ...chat, digest: mode, updatedAt: new Date().toISOString() })
    await sendTelegramMessage(chatId, `Delivery mode set to <code>${mode}</code>.`)
    return { ok: true, action: 'digest-set' }
  }

  if (cmd === '/test') {
    const target = arg || chat.targets[0]?.target || '80.2.323'
    const synthetic = buildSyntheticTestAlert(target)
    await sendTelegramMessage(chatId, formatTelegramAlertHtml(synthetic))
    return { ok: true, action: 'test-sent' }
  }

  await sendTelegramMessage(chatId, HELP_TEXT)
  return { ok: true, action: 'help' }
}

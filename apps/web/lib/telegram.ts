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
import { alertCopy, alertFootnote, BOT_COMMANDS, botText, digestTitle, langFromButton, LINK_TEXT, pickLang } from './alert-text'
import type { BotLang } from './alert-text'
import { siteBaseUrl } from './share'
import { hasRedis, redisCmd } from './upstash'
import { evaluateWatchlist, resolveWatchTargetInput, stableAlertId } from './watchlist'
import type { WatchAlert } from './watchlist'

export interface TelegramUpdate {
  update_id?: number
  message?: {
    message_id?: number
    chat?: { id: number | string; type?: string; username?: string }
    from?: { id?: number; username?: string; language_code?: string }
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

export interface SendOptions {
  /** Rows of one-tap reply buttons. A tap sends the button's text as a normal message. */
  readonly keyboard?: readonly (readonly string[])[]
  readonly removeKeyboard?: boolean
}

/**
 * Sets the "/" menu for one chat in the language it chose. Telegram otherwise picks the menu from the app's own
 * language, so without this a chat that switched to 中文 would still see English command descriptions.
 * Best effort: a failure never blocks the reply.
 */
export async function setChatCommands(chatId: string, lang: BotLang): Promise<void> {
  const token = tgToken()
  if (!token) return
  try {
    await fetch(`${tgApiBase()}/bot${token}/setMyCommands`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        commands: BOT_COMMANDS[lang].map(([command, description]) => ({ command, description })),
        scope: { type: 'chat', chat_id: chatId },
      }),
      signal: AbortSignal.timeout(4000),
    })
  } catch {
    // The menu is a convenience; the language choice itself is already saved.
  }
}

export async function sendTelegramMessage(chatId: string, html: string, options: SendOptions = {}): Promise<{ ok: boolean; error?: string }> {
  const token = tgToken()
  if (!token) return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured' }
  const replyMarkup = options.keyboard
    ? { keyboard: options.keyboard.map((row) => row.map((text) => ({ text }))), resize_keyboard: true, one_time_keyboard: true }
    : options.removeKeyboard
      ? { remove_keyboard: true }
      : undefined
  try {
    const res = await fetch(`${tgApiBase()}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: html,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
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

/** One alert: a plain headline, the facts, one sentence on what it means, and one link. */
export function formatTelegramAlertHtml(alert: WatchAlert, lang: BotLang = 'en'): string {
  const c = alertCopy(alert, lang)
  return [
    `<b>${escHtml(c.headline)}</b>`,
    c.lines.map(escHtml).join('\n'),
    escHtml(c.meaning),
    `<a href="${escHtml(alert.url)}">${LINK_TEXT[lang]}</a>
<i>${escHtml(alertFootnote(alert, lang))}</i>`,
  ].join('\n\n')
}

export function formatTelegramDigestHtml(alerts: readonly WatchAlert[], lang: BotLang = 'en'): string {
  const shown = alerts.slice(0, 8)
  const lines = [`<b>${escHtml(digestTitle(alerts.length, lang))}</b>`]
  for (const a of shown) {
    lines.push(`• ${escHtml(alertCopy(a, lang).headline)}
<a href="${escHtml(a.url)}">${LINK_TEXT[lang]}</a>`)
  }
  if (alerts.length > shown.length) {
    const more = alerts.length - shown.length
    lines.push(lang === 'zh' ? `另有 ${more} 条未列出。` : `${more} more not shown.`)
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
    variant: 'test',
    severity: 'caution',
    target: clean,
    title: `[TEST] Simulated circuit with the same bytes as ${clean}`,
    why: `Simulated test alert: a new circuit #999901 has the same bytes as ${clean}.`,
    detail: 'Synthetic test event triggered on purpose to verify Telegram and webhook delivery end-to-end.',
    left: {
      role: 'watched',
      label: clean === '80.2.323' ? 'FAB-Genisis #80' : clean,
      ref: clean,
      block: 77009439,
      metric: '327 gates',
      actorLabel: 'Holder',
      actor: '0x1111111111111111111111111111111111111111',
      href,
    },
    right: {
      role: 'matched',
      label: 'Circuit #999901',
      ref: '999901.2.323',
      block: 77026940,
      metric: '327 gates (same)',
      actorLabel: 'Holder',
      actor: '0x9999999999999999999999999999999999999999',
      href,
    },
    href,
    url: `${base}${href}`,
    block: 77026940,
    test: true,
  }
}

function emptyChat(chatId: string, username?: string | null, lang: BotLang = 'en'): TelegramChatSub {
  const now = new Date().toISOString()
  return {
    chatId,
    username: username ?? null,
    targets: [],
    quietHours: null,
    digest: 'instant',
    lang,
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

const hm = (h: number): string => `${String(h).padStart(2, '0')}:00`

export async function handleTelegramUpdate(update: TelegramUpdate): Promise<{ ok: boolean; action: string }> {
  const msg = update.message
  if (!msg?.chat?.id || !msg.text) return { ok: true, action: 'ignored' }

  const chatId = String(msg.chat.id)
  const username = msg.from?.username ?? msg.chat.username ?? null
  const text = msg.text.trim()
  const site = siteBaseUrl()

  const saved = await getTelegramChat(chatId)
  let chat = saved ?? emptyChat(chatId, username, pickLang(msg.from?.language_code))
  if (username && chat.username !== username) chat = { ...chat, username }
  const lang: BotLang = chat.lang ?? 'en'
  const T = botText(lang, site)
  const send = (html: string, options?: SendOptions) => sendTelegramMessage(chatId, html, options)

  if (await checkRateLimit('tg-cmd', chatId, 12)) {
    await send(T.rateLimit)
    return { ok: true, action: 'rate-limited' }
  }

  // A language button sends its label as plain text.
  const picked = langFromButton(text)
  if (picked && !text.startsWith('/')) {
    await saveTelegramChat({ ...chat, lang: picked, updatedAt: new Date().toISOString() })
    await send(botText(picked, site).langSet(picked), { removeKeyboard: true })
    await setChatCommands(chatId, picked)
    return { ok: true, action: 'lang-set' }
  }

  const [cmdRaw, ...rest] = text.split(/\s+/)
  const cmd = (cmdRaw ?? '').split('@')[0]!.toLowerCase()
  const arg = rest.join(' ').trim()

  if (cmd === '/lang') {
    const choice = langFromButton(arg)
    if (choice) {
      await saveTelegramChat({ ...chat, lang: choice, updatedAt: new Date().toISOString() })
      await send(botText(choice, site).langSet(choice), { removeKeyboard: true })
      await setChatCommands(chatId, choice)
      return { ok: true, action: 'lang-set' }
    }
    await send(T.langPrompt, { keyboard: T.langButtons })
    return { ok: true, action: 'lang-prompt' }
  }

  if (cmd === '/start') {
    if (!arg) {
      await saveTelegramChat(chat)
      await send(`${T.help}\n\n${T.welcomeTail}`)
      // First contact: offer the language choice once, with the guessed language already in use.
      if (!saved) {
        await setChatCommands(chatId, lang)
        await send(T.langPrompt, { keyboard: T.langButtons })
      }
      return { ok: true, action: 'start-welcome' }
    }

    const targets = await resolveShortStartCode(arg)
    if (!targets || targets.length === 0) {
      await send(T.linkExpired)
      return { ok: true, action: 'start-invalid-code' }
    }

    const res = await addTargetsToChat(chat, targets)
    const lines = [
      T.nowWatching(res.added.length > 0 ? res.added.map((t) => t.target) : targets, res.chat.targets.length, MAX_WATCHES_PER_CHAT, res.added.length === 0),
      ...res.chat.targets.map((t) => `• ${escHtml(t.label)} (<code>${escHtml(t.target)}</code>)`),
    ]
    if (res.skippedCap > 0) lines.push(T.capSkipped(res.skippedCap, MAX_WATCHES_PER_CHAT))
    lines.push(T.previewHint)
    await send(lines.join('\n'))
    return { ok: true, action: 'start-linked' }
  }

  if (cmd === '/watch') {
    if (!arg) {
      await send(T.watchUsage)
      return { ok: true, action: 'watch-usage' }
    }
    const res = await addTargetsToChat(chat, [arg])
    if (res.invalid.length > 0) {
      await send(T.watchInvalid(arg))
      return { ok: true, action: 'watch-invalid' }
    }
    if (res.skippedCap > 0) {
      await send(T.watchCap(MAX_WATCHES_PER_CHAT))
      return { ok: true, action: 'watch-cap' }
    }
    if (res.added.length === 0) {
      await send(T.watchExists(arg, res.chat.targets.length, MAX_WATCHES_PER_CHAT))
      return { ok: true, action: 'watch-exists' }
    }
    const item = res.added[0]!
    await send(T.watchAdded(item.label, item.target, res.chat.targets.length, MAX_WATCHES_PER_CHAT))
    return { ok: true, action: 'watch-added' }
  }

  if (cmd === '/unwatch') {
    if (!arg) {
      await send(T.unwatchUsage)
      return { ok: true, action: 'unwatch-usage' }
    }
    const resolved = await resolveWatchTargetInput(arg)
    const keys = new Set([arg.toLowerCase(), ...(resolved ? [resolved.target.toLowerCase()] : [])])
    const next = chat.targets.filter((t) => !keys.has(t.target.toLowerCase()))
    if (next.length === chat.targets.length) {
      await send(T.unwatchMiss(arg))
      return { ok: true, action: 'unwatch-miss' }
    }
    await saveTelegramChat({ ...chat, targets: next, updatedAt: new Date().toISOString() })
    await send(T.unwatchDone(arg, next.length, MAX_WATCHES_PER_CHAT))
    return { ok: true, action: 'unwatch-removed' }
  }

  if (cmd === '/clear') {
    await saveTelegramChat({ ...chat, targets: [], updatedAt: new Date().toISOString() })
    await send(T.cleared)
    return { ok: true, action: 'cleared' }
  }

  if (cmd === '/list') {
    if (chat.targets.length === 0) {
      await send(T.listEmpty)
      return { ok: true, action: 'list-empty' }
    }
    const quiet = chat.quietHours ? `${hm(chat.quietHours.startHourUtc)}–${hm(chat.quietHours.endHourUtc)} UTC` : null
    const lines = [
      T.listTitle(chat.targets.length, MAX_WATCHES_PER_CHAT),
      ...chat.targets.map((t, i) => `${i + 1}. ${escHtml(t.label)} (<code>${escHtml(t.target)}</code>)`),
      T.listFooter(quiet, chat.digest),
    ]
    await send(lines.join('\n'))
    return { ok: true, action: 'list' }
  }

  if (cmd === '/quiet') {
    if (arg.toLowerCase() === 'off') {
      await saveTelegramChat({ ...chat, quietHours: null, updatedAt: new Date().toISOString() })
      await send(T.quietOff)
      return { ok: true, action: 'quiet-off' }
    }
    const m = /^(\d{1,2})\s*[-:]\s*(\d{1,2})$/.exec(arg)
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 23) {
      await send(T.quietUsage)
      return { ok: true, action: 'quiet-usage' }
    }
    const quietHours = { startHourUtc: Number(m[1]), endHourUtc: Number(m[2]) }
    await saveTelegramChat({ ...chat, quietHours, updatedAt: new Date().toISOString() })
    await send(T.quietSet(`${hm(quietHours.startHourUtc)}–${hm(quietHours.endHourUtc)} UTC`))
    return { ok: true, action: 'quiet-set' }
  }

  if (cmd === '/digest') {
    const mode = arg.toLowerCase()
    if (mode !== 'daily' && mode !== 'instant') {
      await send(T.digestUsage)
      return { ok: true, action: 'digest-usage' }
    }
    await saveTelegramChat({ ...chat, digest: mode, updatedAt: new Date().toISOString() })
    await send(T.digestSet(mode))
    return { ok: true, action: 'digest-set' }
  }

  if (cmd === '/test') {
    const target = arg || chat.targets[0]?.target || '80.2.323'
    await send(formatTelegramAlertHtml(buildSyntheticTestAlert(target), lang))
    return { ok: true, action: 'test-sent' }
  }

  await send(T.help)
  return { ok: true, action: 'help' }
}

import 'server-only'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { hasRedis, redisCmd } from './upstash'
import type { WatchAlert } from './watchlist'

export const MAX_WATCHES_PER_CHAT = 10
export const MAX_WEBHOOKS_PER_ADDRESS = 3
const SEEN_TTL_SECONDS = 30 * 24 * 60 * 60
const START_CODE_TTL_SECONDS = 7 * 24 * 60 * 60

export interface WatchTargetItem {
  readonly target: string
  readonly label: string
  readonly kind: 'circuit' | 'processor' | 'task' | 'address' | 'name'
  readonly addedAt: string
}

export interface QuietHours {
  readonly startHourUtc: number
  readonly endHourUtc: number
}

export interface TelegramChatSub {
  readonly chatId: string
  readonly username?: string | null
  readonly targets: WatchTargetItem[]
  readonly quietHours: QuietHours | null
  readonly digest: 'instant' | 'daily'
  /** Language of the bot's messages. Chats saved before this field existed read as English. */
  readonly lang?: 'en' | 'zh'
  readonly lastDigestDate?: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export interface WebhookSub {
  readonly id: string
  readonly ownerAddress: string
  readonly url: string
  readonly targets: string[]
  readonly label?: string
  readonly tokenHash: string
  readonly createdAt: string
  readonly active: boolean
}

export interface WebhookDeliveryLog {
  readonly deliveryId: string
  readonly webhookId: string
  readonly eventId: string
  readonly attempt: number
  readonly ok: boolean
  readonly statusCode: number | null
  readonly error?: string
  readonly timestamp: string
  readonly nextRetryAt?: string | null
}

export interface PendingWebhookRetry {
  readonly deliveryId: string
  readonly webhookId: string
  readonly alert: WatchAlert
  readonly attempt: number
  readonly nextAttemptAt: number
}

export interface AlertSweepStats {
  readonly lastRunAt: string | null
  readonly lastCheckedBlock: number | null
  readonly runsTotal: number
  readonly alertsSentTotal: number
  readonly testAlertsSentTotal: number
  readonly lastDurationMs: number | null
}

interface LocalAlertState {
  startCodes: Record<string, { targets: string[]; expiresAt: number }>
  tgChats: Record<string, TelegramChatSub>
  tgQueues: Record<string, WatchAlert[]>
  webhooks: Record<string, WebhookSub>
  whLogs: Record<string, WebhookDeliveryLog[]>
  whRetries: Record<string, PendingWebhookRetry>
  seen: Record<string, number>
  stats: AlertSweepStats
  rateLimits: Record<string, { count: number; resetAt: number }>
}

const DEFAULT_STATS: AlertSweepStats = {
  lastRunAt: null,
  lastCheckedBlock: null,
  runsTotal: 0,
  alertsSentTotal: 0,
  testAlertsSentTotal: 0,
  lastDurationMs: null,
}

function localFilePath(): string {
  return process.env.ZHEN_ALERTS_LOCAL_FILE?.trim() || join(process.cwd(), 'data', 'alerts-local.json')
}

function readLocalState(): LocalAlertState {
  const path = localFilePath()
  if (existsSync(path)) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<LocalAlertState>
      return {
        startCodes: parsed.startCodes ?? {},
        tgChats: parsed.tgChats ?? {},
        tgQueues: parsed.tgQueues ?? {},
        webhooks: parsed.webhooks ?? {},
        whLogs: parsed.whLogs ?? {},
        whRetries: parsed.whRetries ?? {},
        seen: parsed.seen ?? {},
        stats: parsed.stats ?? { ...DEFAULT_STATS },
        rateLimits: parsed.rateLimits ?? {},
      }
    } catch {
      // Fall back to empty state when local test file is malformed.
    }
  }
  return {
    startCodes: {},
    tgChats: {},
    tgQueues: {},
    webhooks: {},
    whLogs: {},
    whRetries: {},
    seen: {},
    stats: { ...DEFAULT_STATS },
    rateLimits: {},
  }
}

function writeLocalState(state: LocalAlertState): void {
  const path = localFilePath()
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(state, null, 2))
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export function timingSafeTokenEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

export async function createShortStartCode(rawTargets: readonly string[]): Promise<string> {
  const clean = [...new Set(rawTargets.map((s) => s.trim()).filter(Boolean))].slice(0, MAX_WATCHES_PER_CHAT)
  const code = `z_${sha256Hex(JSON.stringify(clean)).slice(0, 16)}`
  if (hasRedis()) {
    await redisCmd('SET', `zhen:tg:start:${code}`, JSON.stringify(clean), 'EX', START_CODE_TTL_SECONDS)
    return code
  }
  const s = readLocalState()
  s.startCodes[code] = { targets: clean, expiresAt: Date.now() + START_CODE_TTL_SECONDS * 1000 }
  writeLocalState(s)
  return code
}

export async function resolveShortStartCode(code: string): Promise<string[] | null> {
  if (!/^z_[0-9a-f]{16}$/.test(code)) return null
  if (hasRedis()) {
    const raw = await redisCmd<string>('GET', `zhen:tg:start:${code}`)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : null
    } catch {
      return null
    }
  }
  const s = readLocalState()
  const entry = s.startCodes[code]
  if (!entry || entry.expiresAt < Date.now()) return null
  return entry.targets
}

export async function checkRateLimit(scope: string, key: string, maxPerMin: number): Promise<boolean> {
  const bucket = Math.floor(Date.now() / 60_000)
  const k = `zhen:rl:${scope}:${sha256Hex(key).slice(0, 16)}:${bucket}`
  if (hasRedis()) {
    const n = await redisCmd<number>('INCR', k)
    if (n === 1) await redisCmd('EXPIRE', k, 90)
    return typeof n === 'number' && n > maxPerMin
  }
  const s = readLocalState()
  const cur = s.rateLimits[k]
  const nextCount = cur && cur.resetAt > Date.now() ? cur.count + 1 : 1
  s.rateLimits[k] = { count: nextCount, resetAt: Date.now() + 60_000 }
  writeLocalState(s)
  return nextCount > maxPerMin
}

export async function getTelegramChat(chatId: string): Promise<TelegramChatSub | null> {
  if (hasRedis()) {
    const raw = await redisCmd<string>('GET', `zhen:tg:chat:${chatId}`)
    if (!raw) return null
    try {
      return JSON.parse(raw) as TelegramChatSub
    } catch {
      return null
    }
  }
  const s = readLocalState()
  return s.tgChats[chatId] ?? null
}

export async function saveTelegramChat(chat: TelegramChatSub): Promise<void> {
  if (hasRedis()) {
    await redisCmd('SET', `zhen:tg:chat:${chat.chatId}`, JSON.stringify(chat))
    if (chat.targets.length > 0) {
      await redisCmd('SADD', 'zhen:tg:chats', chat.chatId)
    } else {
      await redisCmd('SREM', 'zhen:tg:chats', chat.chatId)
    }
    return
  }
  const s = readLocalState()
  s.tgChats[chat.chatId] = chat
  writeLocalState(s)
}

export async function listTelegramChats(): Promise<TelegramChatSub[]> {
  if (hasRedis()) {
    const ids = await redisCmd<string[]>('SMEMBERS', 'zhen:tg:chats')
    if (!Array.isArray(ids) || ids.length === 0) return []
    const chats = await Promise.all(ids.map((id) => getTelegramChat(id)))
    return chats.filter((c): c is TelegramChatSub => Boolean(c && c.targets.length > 0))
  }
  const s = readLocalState()
  return Object.values(s.tgChats).filter((c) => c.targets.length > 0)
}

export async function enqueueTelegramAlert(chatId: string, alert: WatchAlert): Promise<void> {
  if (hasRedis()) {
    await redisCmd('RPUSH', `zhen:tg:queue:${chatId}`, JSON.stringify(alert))
    await redisCmd('LTRIM', `zhen:tg:queue:${chatId}`, -50, -1)
    return
  }
  const s = readLocalState()
  const q = s.tgQueues[chatId] ?? []
  q.push(alert)
  s.tgQueues[chatId] = q.slice(-50)
  writeLocalState(s)
}

export async function drainTelegramQueue(chatId: string): Promise<WatchAlert[]> {
  if (hasRedis()) {
    const items = await redisCmd<string[]>('LRANGE', `zhen:tg:queue:${chatId}`, 0, -1)
    if (!Array.isArray(items) || items.length === 0) return []
    await redisCmd('DEL', `zhen:tg:queue:${chatId}`)
    const out: WatchAlert[] = []
    for (const raw of items) {
      try {
        out.push(JSON.parse(raw) as WatchAlert)
      } catch {
        // Ignore malformed queue entries.
      }
    }
    return out
  }
  const s = readLocalState()
  const items = s.tgQueues[chatId] ?? []
  if (items.length === 0) return []
  delete s.tgQueues[chatId]
  writeLocalState(s)
  return items
}

export async function createWebhookSub(input: {
  ownerAddress: string
  url: string
  targets: string[]
  label?: string
}): Promise<{ webhook: WebhookSub; manageToken: string }> {
  const owner = input.ownerAddress.toLowerCase()
  const id = `wh_${randomBytes(8).toString('hex')}`
  const manageToken = `whsec_${randomBytes(20).toString('hex')}`
  const webhook: WebhookSub = {
    id,
    ownerAddress: owner,
    url: input.url,
    targets: input.targets.slice(0, 20),
    ...(input.label ? { label: input.label } : {}),
    tokenHash: sha256Hex(manageToken),
    createdAt: new Date().toISOString(),
    active: true,
  }
  if (hasRedis()) {
    await redisCmd('SET', `zhen:wh:item:${id}`, JSON.stringify(webhook))
    await redisCmd('SADD', `zhen:wh:addr:${owner}`, id)
    await redisCmd('SADD', 'zhen:wh:ids', id)
    return { webhook, manageToken }
  }
  const s = readLocalState()
  s.webhooks[id] = webhook
  writeLocalState(s)
  return { webhook, manageToken }
}

export async function getWebhookSub(id: string): Promise<WebhookSub | null> {
  if (hasRedis()) {
    const raw = await redisCmd<string>('GET', `zhen:wh:item:${id}`)
    if (!raw) return null
    try {
      return JSON.parse(raw) as WebhookSub
    } catch {
      return null
    }
  }
  return readLocalState().webhooks[id] ?? null
}

export async function listWebhooksByAddress(ownerAddress: string): Promise<WebhookSub[]> {
  const owner = ownerAddress.toLowerCase()
  if (hasRedis()) {
    const ids = await redisCmd<string[]>('SMEMBERS', `zhen:wh:addr:${owner}`)
    if (!Array.isArray(ids) || ids.length === 0) return []
    const items = await Promise.all(ids.map((id) => getWebhookSub(id)))
    return items.filter((w): w is WebhookSub => Boolean(w && w.active))
  }
  return Object.values(readLocalState().webhooks).filter((w) => w.ownerAddress === owner && w.active)
}

export async function listAllActiveWebhooks(): Promise<WebhookSub[]> {
  if (hasRedis()) {
    const ids = await redisCmd<string[]>('SMEMBERS', 'zhen:wh:ids')
    if (!Array.isArray(ids) || ids.length === 0) return []
    const items = await Promise.all(ids.map((id) => getWebhookSub(id)))
    return items.filter((w): w is WebhookSub => Boolean(w && w.active && w.targets.length > 0))
  }
  return Object.values(readLocalState().webhooks).filter((w) => w.active && w.targets.length > 0)
}

export async function deleteWebhookSub(id: string): Promise<boolean> {
  const existing = await getWebhookSub(id)
  if (!existing) return false
  if (hasRedis()) {
    await redisCmd('DEL', `zhen:wh:item:${id}`)
    await redisCmd('SREM', `zhen:wh:addr:${existing.ownerAddress}`, id)
    await redisCmd('SREM', 'zhen:wh:ids', id)
    return true
  }
  const s = readLocalState()
  delete s.webhooks[id]
  writeLocalState(s)
  return true
}

export async function appendWebhookLog(webhookId: string, entry: WebhookDeliveryLog): Promise<void> {
  if (hasRedis()) {
    await redisCmd('LPUSH', `zhen:wh:log:${webhookId}`, JSON.stringify(entry))
    await redisCmd('LTRIM', `zhen:wh:log:${webhookId}`, 0, 49)
    return
  }
  const s = readLocalState()
  const logs = s.whLogs[webhookId] ?? []
  logs.unshift(entry)
  s.whLogs[webhookId] = logs.slice(0, 50)
  writeLocalState(s)
}

export async function getWebhookLogs(webhookId: string): Promise<WebhookDeliveryLog[]> {
  if (hasRedis()) {
    const raw = await redisCmd<string[]>('LRANGE', `zhen:wh:log:${webhookId}`, 0, 49)
    if (!Array.isArray(raw)) return []
    const out: WebhookDeliveryLog[] = []
    for (const item of raw) {
      try {
        out.push(JSON.parse(item) as WebhookDeliveryLog)
      } catch {
        // Ignore malformed log entry.
      }
    }
    return out
  }
  return readLocalState().whLogs[webhookId] ?? []
}

export async function setPendingRetry(retry: PendingWebhookRetry): Promise<void> {
  if (hasRedis()) {
    await redisCmd('HSET', 'zhen:wh:retries', retry.deliveryId, JSON.stringify(retry))
    return
  }
  const s = readLocalState()
  s.whRetries[retry.deliveryId] = retry
  writeLocalState(s)
}

export async function deletePendingRetry(deliveryId: string): Promise<void> {
  if (hasRedis()) {
    await redisCmd('HDEL', 'zhen:wh:retries', deliveryId)
    return
  }
  const s = readLocalState()
  delete s.whRetries[deliveryId]
  writeLocalState(s)
}

export async function listPendingRetries(): Promise<PendingWebhookRetry[]> {
  if (hasRedis()) {
    const raw = await redisCmd<string[]>('HVALS', 'zhen:wh:retries')
    if (!Array.isArray(raw)) return []
    const out: PendingWebhookRetry[] = []
    for (const item of raw) {
      try {
        out.push(JSON.parse(item) as PendingWebhookRetry)
      } catch {
        // Ignore malformed retry entry.
      }
    }
    return out
  }
  return Object.values(readLocalState().whRetries)
}

/** Atomic deduplication: returns true ONLY the first time (subscriberKey, eventId) is seen. */
export async function markEventDeliveredIfNew(subscriberKey: string, eventId: string): Promise<boolean> {
  const key = `zhen:alerts:seen:${subscriberKey}:${eventId}`
  if (hasRedis()) {
    const res = await redisCmd<string | null>('SET', key, '1', 'NX', 'EX', SEEN_TTL_SECONDS)
    return res === 'OK'
  }
  const s = readLocalState()
  const now = Date.now()
  if (s.seen[key] && s.seen[key]! > now) return false
  s.seen[key] = now + SEEN_TTL_SECONDS * 1000
  writeLocalState(s)
  return true
}

export async function seedBaselineSeenEvents(subscriberKey: string, eventIds: readonly string[]): Promise<void> {
  for (const id of eventIds) {
    await markEventDeliveredIfNew(subscriberKey, id)
  }
}

export async function getAlertStats(): Promise<AlertSweepStats> {
  if (hasRedis()) {
    const raw = await redisCmd<string>('GET', 'zhen:alerts:stats')
    if (!raw) return { ...DEFAULT_STATS }
    try {
      return { ...DEFAULT_STATS, ...(JSON.parse(raw) as Partial<AlertSweepStats>) }
    } catch {
      return { ...DEFAULT_STATS }
    }
  }
  return readLocalState().stats
}

export async function recordAlertSweepStats(delta: {
  checkedBlock: number
  alertsSent: number
  testAlertsSent?: number
  durationMs: number
}): Promise<AlertSweepStats> {
  const cur = await getAlertStats()
  const next: AlertSweepStats = {
    lastRunAt: new Date().toISOString(),
    lastCheckedBlock: delta.checkedBlock,
    runsTotal: cur.runsTotal + 1,
    alertsSentTotal: cur.alertsSentTotal + delta.alertsSent,
    testAlertsSentTotal: cur.testAlertsSentTotal + (delta.testAlertsSent ?? 0),
    lastDurationMs: delta.durationMs,
  }
  if (hasRedis()) {
    await redisCmd('SET', 'zhen:alerts:stats', JSON.stringify(next))
    return next
  }
  const s = readLocalState()
  s.stats = next
  writeLocalState(s)
  return next
}

export async function getAlertStatusSummary(): Promise<{
  stats: AlertSweepStats
  telegramChats: number
  telegramWatches: number
  webhooks: number
  pendingRetries: number
}> {
  const [stats, chats, webhooks, retries] = await Promise.all([
    getAlertStats(),
    listTelegramChats(),
    listAllActiveWebhooks(),
    listPendingRetries(),
  ])
  const telegramWatches = chats.reduce((acc, c) => acc + c.targets.length, 0)
  return {
    stats,
    telegramChats: chats.length,
    telegramWatches,
    webhooks: webhooks.length,
    pendingRetries: retries.length,
  }
}

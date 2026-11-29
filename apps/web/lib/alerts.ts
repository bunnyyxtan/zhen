import 'server-only'
import {
  deletePendingRetry,
  drainTelegramQueue,
  enqueueTelegramAlert,
  getWebhookSub,
  listAllActiveWebhooks,
  listPendingRetries,
  listTelegramChats,
  markEventDeliveredIfNew,
  recordAlertSweepStats,
  saveTelegramChat,
} from './alert-store'
import type { QuietHours } from './alert-store'
import { formatTelegramAlertHtml, formatTelegramDigestHtml, sendTelegramMessage } from './telegram'
import { getLiveDelta } from './live-delta'
import { evaluateWatchlist } from './watchlist'
import type { WatchAlert } from './watchlist'
import { deliverWebhookEvent } from './webhooks'

export function isInQuietHours(q: QuietHours | null, now: Date = new Date()): boolean {
  if (!q) return false
  const h = now.getUTCHours()
  if (q.startHourUtc === q.endHourUtc) return false
  if (q.startHourUtc < q.endHourUtc) {
    return h >= q.startHourUtc && h < q.endHourUtc
  }
  return h >= q.startHourUtc || h < q.endHourUtc
}

export interface SweepResult {
  readonly ok: true
  readonly checkedBlock: number
  readonly evaluatedTargets: number
  readonly telegramSent: number
  readonly webhooksSent: number
  readonly retriesProcessed: number
  readonly skippedDuplicates: number
  readonly queuedForQuietOrDigest: number
  readonly durationMs: number
}

export async function runAlertsSweep(options?: {
  simulatedAlerts?: readonly WatchAlert[]
  ignoreQuiet?: boolean
  now?: Date
  forceRetries?: boolean
}): Promise<SweepResult> {
  const startedAt = Date.now()
  const now = options?.now ?? new Date()
  const todayUtc = now.toISOString().slice(0, 10)

  const [chats, webhooks, retries] = await Promise.all([
    listTelegramChats(),
    listAllActiveWebhooks(),
    listPendingRetries(),
  ])

  const uniqueTargets = new Set<string>()
  for (const c of chats) {
    for (const t of c.targets) uniqueTargets.add(t.target)
  }
  for (const w of webhooks) {
    for (const t of w.targets) uniqueTargets.add(t)
  }

  const targetList = [...uniqueTargets]
  const report =
    targetList.length > 0
      ? await evaluateWatchlist(targetList)
      : await (async () => {
          // Nothing is watched, so there is nothing to compare against the chain: skip the live RPC read.
          return {
            generatedAt: now.toISOString(),
            snapshotBlock: 0,
            liveHeadBlock: null,
            items: [],
            alerts: [],
          }
        })()

  const allAlerts: WatchAlert[] = [...report.alerts, ...(options?.simulatedAlerts ?? [])]

  let telegramSent = 0
  let webhooksSent = 0
  let retriesProcessed = 0
  let skippedDuplicates = 0
  let queuedForQuietOrDigest = 0
  let testAlertsSent = 0

  for (const chat of chats) {
    const watched = new Set(chat.targets.map((t) => t.target.toLowerCase()))
    const matching = allAlerts.filter((a) => watched.has(a.target.toLowerCase()))
    const quiet = !options?.ignoreQuiet && isInQuietHours(chat.quietHours, now)

    for (const alert of matching) {
      const isNew = await markEventDeliveredIfNew(`tg:${chat.chatId}`, alert.id)
      if (!isNew) {
        skippedDuplicates += 1
        continue
      }
      if (quiet || chat.digest === 'daily') {
        await enqueueTelegramAlert(chat.chatId, alert)
        queuedForQuietOrDigest += 1
      } else {
        const res = await sendTelegramMessage(chat.chatId, formatTelegramAlertHtml(alert, chat.lang ?? 'en'))
        if (res.ok) {
          telegramSent += 1
          if (alert.test) testAlertsSent += 1
        }
      }
    }

    const shouldFlushDigest =
      chat.digest === 'daily' && !quiet && now.getUTCHours() >= 8 && chat.lastDigestDate !== todayUtc
    const shouldFlushQuiet = chat.digest === 'instant' && !quiet

    if (shouldFlushDigest || shouldFlushQuiet) {
      const queued = await drainTelegramQueue(chat.chatId)
      if (queued.length > 0) {
        if (chat.digest === 'daily') {
          const res = await sendTelegramMessage(chat.chatId, formatTelegramDigestHtml(queued, chat.lang ?? 'en'))
          if (res.ok) {
            telegramSent += queued.length
            await saveTelegramChat({ ...chat, lastDigestDate: todayUtc, updatedAt: now.toISOString() })
          }
        } else {
          for (const qAlert of queued) {
            const res = await sendTelegramMessage(chat.chatId, formatTelegramAlertHtml(qAlert, chat.lang ?? 'en'))
            if (res.ok) telegramSent += 1
          }
        }
      }
    }
  }

  for (const wh of webhooks) {
    const watched = new Set(wh.targets.map((t) => t.toLowerCase()))
    const matching = allAlerts.filter((a) => watched.has(a.target.toLowerCase()))
    for (const alert of matching) {
      const isNew = await markEventDeliveredIfNew(`wh:${wh.id}`, alert.id)
      if (!isNew) {
        skippedDuplicates += 1
        continue
      }
      const log = await deliverWebhookEvent(wh, alert, 1)
      if (log.ok) {
        webhooksSent += 1
        if (alert.test) testAlertsSent += 1
      }
    }
  }

  for (const retry of retries) {
    if (!options?.forceRetries && retry.nextAttemptAt > Date.now()) continue
    const wh = await getWebhookSub(retry.webhookId)
    if (!wh || !wh.active) {
      await deletePendingRetry(retry.deliveryId)
      continue
    }
    const log = await deliverWebhookEvent(wh, retry.alert, retry.attempt, retry.deliveryId)
    retriesProcessed += 1
    if (log.ok) webhooksSent += 1
  }

  const checkedBlock = report.liveHeadBlock ?? report.snapshotBlock
  const durationMs = Date.now() - startedAt
  await recordAlertSweepStats({
    checkedBlock,
    alertsSent: Math.max(0, telegramSent + webhooksSent - testAlertsSent),
    testAlertsSent,
    durationMs,
  })

  return {
    ok: true,
    checkedBlock,
    evaluatedTargets: targetList.length,
    telegramSent,
    webhooksSent,
    retriesProcessed,
    skippedDuplicates,
    queuedForQuietOrDigest,
    durationMs,
  }
}

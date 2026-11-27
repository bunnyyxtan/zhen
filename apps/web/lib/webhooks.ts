import 'server-only'
import { randomBytes } from 'node:crypto'
import { XLAYER_CHAIN_ID } from '@zhen/indexer'
import { keccak256, toBytes } from 'viem'
import {
  appendWebhookLog,
  deletePendingRetry,
  setPendingRetry,
} from './alert-store'
import type { WebhookDeliveryLog, WebhookSub } from './alert-store'
import { badgeConfig } from './badge-signer'
import type { WatchAlert } from './watchlist'

export const ALERT_WEBHOOK_DOMAIN = {
  name: 'ZhenAlertWebhook',
  version: '1',
  chainId: XLAYER_CHAIN_ID,
} as const

export const ALERT_WEBHOOK_TYPES = {
  AlertEvent: [
    { name: 'eventId', type: 'string' },
    { name: 'webhookId', type: 'string' },
    { name: 'kind', type: 'string' },
    { name: 'severity', type: 'string' },
    { name: 'target', type: 'string' },
    { name: 'block', type: 'uint64' },
    { name: 'timestamp', type: 'uint64' },
    { name: 'bodyHash', type: 'bytes32' },
  ],
} as const

const BACKOFF_SECONDS = [60, 300, 1800] as const

const PRIVATE_HOST_PATTERNS: readonly RegExp[] = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\./,
  /^\[::1\]$/i,
  /^\[fc/i,
  /^\[fd/i,
  /^\[fe80:/i,
]

export function validateWebhookUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    return { ok: false, error: 'Invalid webhook URL' }
  }

  const allowLocal = process.env.NODE_ENV !== 'production' || process.env.ZHEN_ALLOW_LOCAL_WEBHOOK === '1'
  const isLoopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '[::1]'

  if (parsed.protocol !== 'https:' && !(allowLocal && parsed.protocol === 'http:' && isLoopback)) {
    return { ok: false, error: 'Webhook URL must use https://' }
  }

  if (!(allowLocal && isLoopback)) {
    if (PRIVATE_HOST_PATTERNS.some((re) => re.test(parsed.hostname))) {
      return { ok: false, error: 'Private or loopback webhook hosts are not allowed' }
    }
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Webhook URL must not contain embedded credentials' }
  }

  return { ok: true, url: parsed.toString() }
}

export function maskWebhookUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl)
    return `${u.protocol}//${u.host}/***`
  } catch {
    return '***'
  }
}

export async function signWebhookPayload(
  webhookId: string,
  alert: WatchAlert,
  timestamp: number,
): Promise<{
  rawBody: string
  bodyHash: `0x${string}`
  signature: `0x${string}`
  signer: `0x${string}`
} | null> {
  const config = badgeConfig()
  if (!config) return null

  const rawBody = JSON.stringify({
    ok: true,
    webhookId,
    timestamp,
    signer: config.account.address,
    event: {
      id: alert.id,
      kind: alert.kind,
      severity: alert.severity,
      target: alert.target,
      title: alert.title,
      why: alert.why,
      left: alert.left,
      right: alert.right,
      url: alert.url,
      block: alert.block,
      test: Boolean(alert.test),
    },
  })

  const bodyHash = keccak256(toBytes(rawBody))
  const signature = await config.account.signTypedData({
    domain: ALERT_WEBHOOK_DOMAIN,
    types: ALERT_WEBHOOK_TYPES,
    primaryType: 'AlertEvent',
    message: {
      eventId: alert.id,
      webhookId,
      kind: alert.kind,
      severity: alert.severity,
      target: alert.target,
      block: BigInt(alert.block),
      timestamp: BigInt(timestamp),
      bodyHash,
    },
  })

  return {
    rawBody,
    bodyHash,
    signature,
    signer: config.account.address,
  }
}

export async function deliverWebhookEvent(
  webhook: WebhookSub,
  alert: WatchAlert,
  attempt = 1,
  deliveryId = `del_${randomBytes(6).toString('hex')}`,
): Promise<WebhookDeliveryLog> {
  const timestamp = Math.floor(Date.now() / 1000)
  const signed = await signWebhookPayload(webhook.id, alert, timestamp)
  if (!signed) {
    const log: WebhookDeliveryLog = {
      deliveryId,
      webhookId: webhook.id,
      eventId: alert.id,
      attempt,
      ok: false,
      statusCode: null,
      error: 'ZHEN_SIGNER_KEY is not configured',
      timestamp: new Date().toISOString(),
      nextRetryAt: null,
    }
    await appendWebhookLog(webhook.id, log)
    return log
  }

  let statusCode: number | null = null
  let ok = false
  let errMsg: string | undefined

  try {
    const res = await fetch(webhook.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-zhen-event-id': alert.id,
        'x-zhen-webhook-id': webhook.id,
        'x-zhen-timestamp': String(timestamp),
        'x-zhen-signer': signed.signer,
        'x-zhen-body-hash': signed.bodyHash,
        'x-zhen-signature': signed.signature,
        'x-zhen-domain': `${ALERT_WEBHOOK_DOMAIN.name}/${ALERT_WEBHOOK_DOMAIN.version}/${ALERT_WEBHOOK_DOMAIN.chainId}`,
      },
      body: signed.rawBody,
      signal: AbortSignal.timeout(4000),
    })
    statusCode = res.status
    ok = res.ok
    if (!ok) errMsg = `HTTP ${res.status}`
  } catch (e) {
    errMsg = e instanceof Error ? e.message : 'Delivery request failed'
  }

  let nextRetryAt: string | null = null
  if (ok) {
    await deletePendingRetry(deliveryId)
  } else if (attempt <= BACKOFF_SECONDS.length) {
    const delaySec = BACKOFF_SECONDS[attempt - 1]!
    const nextMs = Date.now() + delaySec * 1000
    nextRetryAt = new Date(nextMs).toISOString()
    await setPendingRetry({
      deliveryId,
      webhookId: webhook.id,
      alert,
      attempt: attempt + 1,
      nextAttemptAt: nextMs,
    })
  } else {
    await deletePendingRetry(deliveryId)
  }

  const log: WebhookDeliveryLog = {
    deliveryId,
    webhookId: webhook.id,
    eventId: alert.id,
    attempt,
    ok,
    statusCode,
    ...(errMsg ? { error: errMsg } : {}),
    timestamp: new Date().toISOString(),
    nextRetryAt,
  }
  await appendWebhookLog(webhook.id, log)
  return log
}

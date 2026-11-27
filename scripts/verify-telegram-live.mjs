/**
 * Pre-deploy live Telegram /test alert, EIP-712 signed webhook, and Upstash Redis deduplication check.
 * Must be run from apps/web:
 *   ..\..\node_modules\.bin\tsx.cmd --conditions=react-server ..\..\scripts\verify-telegram-live.mjs
 * Reads apps/web/.env.local without printing any secret values.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { keccak256, toBytes, verifyTypedData } from 'viem'

const envCandidates = [resolve(process.cwd(), '.env.local'), resolve(process.cwd(), 'apps/web/.env.local')]
const envPath = envCandidates.find((p) => existsSync(p))
if (envPath) {
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const eq = t.indexOf('=')
    if (eq === -1) continue
    const k = t.slice(0, eq).trim()
    let v = t.slice(eq + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (!process.env[k]) process.env[k] = v
  }
}

process.env.ZHEN_ALLOW_LOCAL_WEBHOOK = '1'

const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
const tgSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim()
const cronSecret = process.env.CRON_SECRET?.trim()
const signerKey = process.env.ZHEN_SIGNER_KEY?.trim()
const redisUrl = (process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL)?.trim()
const redisToken = (process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN)?.trim()

console.log('Env check:', {
  TELEGRAM_BOT_TOKEN: Boolean(token),
  TELEGRAM_WEBHOOK_SECRET: Boolean(tgSecret),
  CRON_SECRET: Boolean(cronSecret),
  ZHEN_SIGNER_KEY: Boolean(signerKey),
  UPSTASH_OR_KV_REDIS: Boolean(redisUrl && redisToken),
})

if (!token || !tgSecret || !cronSecret || !signerKey || !redisUrl || !redisToken) {
  console.error('Missing required env vars in apps/web/.env.local')
  process.exit(2)
}

const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`)
const me = await meRes.json()
if (!me.ok) {
  console.error('Telegram getMe failed:', me.description ?? meRes.status)
  process.exit(1)
}
console.log('Telegram bot connected:', `@${me.result.username}`)

let chatId = process.env.ZHEN_TEST_TG_CHAT_ID?.trim()
if (!chatId) {
  const updRes = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=20`)
  const upd = await updRes.json()
  if (!upd.ok) {
    console.error('Telegram getUpdates failed:', upd.description ?? updRes.status)
    process.exit(1)
  }
  if (Array.isArray(upd.result) && upd.result.length > 0) {
    const last = [...upd.result].reverse().find((u) => u.message?.chat?.id)
    if (last) {
      chatId = String(last.message.chat.id)
      await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=${last.update_id + 1}&limit=1`)
    }
  }
}

if (!chatId) {
  console.log(`NO_CHAT_YET: Open https://t.me/${me.result.username} and send /start, then rerun.`)
  process.exit(3)
}

const maskedChatId = chatId.length > 4 ? `***${chatId.slice(-4)}` : '***'

const { saveTelegramChat, getTelegramChat, seedBaselineSeenEvents } = await import('../apps/web/lib/alert-store.ts')
const { buildSyntheticTestAlert, formatTelegramAlertHtml } = await import('../apps/web/lib/telegram.ts')
const { evaluateWatchlist } = await import('../apps/web/lib/watchlist.ts')
const { ALERT_WEBHOOK_DOMAIN, ALERT_WEBHOOK_TYPES } = await import('../apps/web/lib/webhooks.ts')
const { POST: webhooksPost, DELETE: webhooksDelete } = await import('../apps/web/app/api/v1/webhooks/route.ts')
const { POST: alertsRunPost } = await import('../apps/web/app/api/v1/alerts/run/route.ts')

const deliveries = []
const server = createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const rawBody = Buffer.concat(chunks).toString('utf8')
  deliveries.push({ headers: req.headers, rawBody })
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ ok: true }))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port

const previousChat = await getTelegramChat(chatId)
let createdWebhook = null

try {
  // 1. Temporarily attach 80.2.323 to the user's chat (seeding baseline snapshot alerts so only [TEST] fires)
  const now = new Date().toISOString()
  await saveTelegramChat({
    chatId,
    username: previousChat?.username ?? null,
    targets: [{ target: '80.2.323', label: 'FAB-Genisis #80', kind: 'circuit', addedAt: now }],
    quietHours: null,
    digest: 'instant',
    lastDigestDate: null,
    createdAt: previousChat?.createdAt ?? now,
    updatedAt: now,
  })
  const baseline = await evaluateWatchlist(['80.2.323'])
  await seedBaselineSeenEvents(`tg:${chatId}`, baseline.alerts.map((a) => a.id))

  // 2. Register temporary localhost webhook
  const whRes = await webhooksPost(
    new Request('http://localhost/api/v1/webhooks', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ownerAddress: '0x0b81db635ac8ef39c470fb7431655a8d79bdb82c',
        url: `http://127.0.0.1:${port}/hook`,
        targets: ['80.2.323'],
        label: 'pre-deploy-live-test',
      }),
    }),
  )
  assert.equal(whRes.status, 201, `Webhook registration failed: ${whRes.status}`)
  createdWebhook = await whRes.json()

  // 3. Sweep 1: trigger live [TEST] alert to Telegram + signed webhook
  const seedKey = `live-${Date.now()}`
  const expectedHtml = formatTelegramAlertHtml(buildSyntheticTestAlert('80.2.323', seedKey))
  const sweep1Res = await alertsRunPost(
    new Request('http://localhost/api/v1/alerts/run', {
      method: 'POST',
      headers: { authorization: `Bearer ${cronSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({ testAlert: true, target: '80.2.323', seedKey }),
    }),
  )
  assert.equal(sweep1Res.status, 200)
  const sweep1 = await sweep1Res.json()

  // 4. Sweep 2: immediate rerun with the exact same seedKey -> must send nothing twice
  const sweep2Res = await alertsRunPost(
    new Request('http://localhost/api/v1/alerts/run', {
      method: 'POST',
      headers: { authorization: `Bearer ${cronSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({ testAlert: true, target: '80.2.323', seedKey }),
    }),
  )
  assert.equal(sweep2Res.status, 200)
  const sweep2 = await sweep2Res.json()

  assert.equal(sweep1.telegramSent, 1, 'Expected 1 Telegram test alert on sweep 1')
  assert.equal(sweep1.webhooksSent, 1, 'Expected 1 signed webhook on sweep 1')
  assert.equal(sweep2.telegramSent, 0, 'Expected 0 Telegram alerts on rerun')
  assert.equal(sweep2.webhooksSent, 0, 'Expected 0 webhook deliveries on rerun')
  assert.ok(sweep2.skippedDuplicates >= 2, 'Expected both Telegram and webhook to be deduplicated')

  // 5. Verify EIP-712 webhook signature
  assert.equal(deliveries.length, 1)
  const d = deliveries[0]
  const bodyObj = JSON.parse(d.rawBody)
  const computedBodyHash = keccak256(toBytes(d.rawBody))
  assert.equal(computedBodyHash, d.headers['x-zhen-body-hash'])

  const verified = await verifyTypedData({
    address: d.headers['x-zhen-signer'],
    domain: ALERT_WEBHOOK_DOMAIN,
    types: ALERT_WEBHOOK_TYPES,
    primaryType: 'AlertEvent',
    message: {
      eventId: d.headers['x-zhen-event-id'],
      webhookId: d.headers['x-zhen-webhook-id'],
      kind: bodyObj.event.kind,
      severity: bodyObj.event.severity,
      target: bodyObj.event.target,
      block: BigInt(bodyObj.event.block),
      timestamp: BigInt(d.headers['x-zhen-timestamp']),
      bodyHash: computedBodyHash,
    },
    signature: d.headers['x-zhen-signature'],
  })
  assert.equal(verified, true)

  console.log('LIVE_CHAT_MASKED:', maskedChatId)
  console.log('TELEGRAM_MESSAGE_HTML_START')
  console.log(expectedHtml)
  console.log('TELEGRAM_MESSAGE_HTML_END')
  console.log('SWEEP_1:', JSON.stringify(sweep1))
  console.log('SWEEP_2_RERUN:', JSON.stringify(sweep2))
  console.log('WEBHOOK_SIGNATURE_CHECK:', JSON.stringify({
    signer: d.headers['x-zhen-signer'],
    domain: d.headers['x-zhen-domain'],
    eventId: d.headers['x-zhen-event-id'],
    webhookId: d.headers['x-zhen-webhook-id'],
    bodyHash: d.headers['x-zhen-body-hash'],
    signature: d.headers['x-zhen-signature'],
    verified,
  }))
} finally {
  server.close()
  if (createdWebhook?.webhook?.id && createdWebhook?.manageToken) {
    await webhooksDelete(
      new Request(`http://localhost/api/v1/webhooks?id=${createdWebhook.webhook.id}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${createdWebhook.manageToken}` },
      }),
    ).catch(() => {})
  }
  // Restore user's chat watch state (empty if they had only sent /start)
  if (previousChat) {
    await saveTelegramChat(previousChat).catch(() => {})
  } else {
    const emptyNow = new Date().toISOString()
    await saveTelegramChat({
      chatId,
      username: null,
      targets: [],
      quietHours: null,
      digest: 'instant',
      lastDigestDate: null,
      createdAt: emptyNow,
      updatedAt: emptyNow,
    }).catch(() => {})
  }
}

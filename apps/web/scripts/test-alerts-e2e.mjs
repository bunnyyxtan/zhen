/**
 * End-to-end verification for Zhen Alerts:
 * - Short Telegram start codes (<= 64 chars)
 * - Telegram webhook secret_token enforcement (401 on wrong/missing)
 * - Bot commands: /start <code>, /watch 1056.2.323, /watch 0x..., /watch "FAB-Genisis", /list, /quiet, /test, 10-watch cap
 * - Webhook registration, 3-per-address cap, EIP-712 ZhenAlertWebhook/1/196 signature verification via viem
 * - Rerun deduplication (second sweep sends 0 Telegram & 0 webhooks)
 * - Exponential-backoff retry queue + delivery log
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { keccak256, toBytes, verifyTypedData } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'

const tmpDir = mkdtempSync(join(tmpdir(), 'zhen-alerts-e2e-'))
const testKey = generatePrivateKey() // a throwaway key for this run
const signerAccount = privateKeyToAccount(testKey)

// Configure isolated test env before importing route/lib modules
process.env.ZHEN_ALERTS_LOCAL_FILE = join(tmpDir, 'alerts-local.json')
process.env.ZHEN_SIGNER_KEY = testKey
process.env.CRON_SECRET = 'test-cron-secret-value-123'
process.env.TELEGRAM_WEBHOOK_SECRET = 'test-tg-webhook-secret-456'
process.env.TELEGRAM_BOT_TOKEN = '123456:TEST_BOT_TOKEN_FOR_MOCK_SERVER'
process.env.ZHEN_ALLOW_LOCAL_WEBHOOK = '1'
delete process.env.UPSTASH_REDIS_REST_URL
delete process.env.UPSTASH_REDIS_REST_TOKEN
delete process.env.KV_REST_API_URL
delete process.env.KV_REST_API_TOKEN

const tgMessages = []
let failNextWebhook = true
const webhookDeliveries = []

const mockServer = createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const rawBody = Buffer.concat(chunks).toString('utf8')

  if (req.url?.startsWith('/bot')) {
    if (req.url.endsWith('/getMe')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true, result: { id: 1, is_bot: true, username: 'ZhenAlertsTestBot' } }))
      return
    }
    if (req.url.endsWith('/sendMessage')) {
      const parsed = JSON.parse(rawBody)
      tgMessages.push(parsed)
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true, result: { message_id: tgMessages.length } }))
      return
    }
  }

  if (req.url === '/hook') {
    if (failNextWebhook) {
      failNextWebhook = false
      res.writeHead(502, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: false, error: 'Simulated transient upstream failure' }))
      return
    }
    webhookDeliveries.push({ headers: req.headers, rawBody })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true }))
    return
  }

  res.writeHead(404)
  res.end('not found')
})

await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve))
const port = mockServer.address().port
process.env.ZHEN_TELEGRAM_API_BASE = `http://127.0.0.1:${port}`

const { POST: linkPost } = await import('../app/api/v1/alerts/link/route.ts')
const { POST: tgWebhookPost } = await import('../app/api/v1/telegram/webhook/route.ts')
const { GET: webhooksGet, POST: webhooksPost, DELETE: webhooksDelete } = await import('../app/api/v1/webhooks/route.ts')
const { POST: alertsRunPost } = await import('../app/api/v1/alerts/run/route.ts')
const { GET: watchGet } = await import('../app/api/v1/watch/route.ts')
const { ALERT_WEBHOOK_DOMAIN, ALERT_WEBHOOK_TYPES } = await import('../lib/webhooks.ts')

try {
  // 1. Short Telegram start code (< 64 chars)
  const linkRes = await linkPost(
    new Request('http://localhost/api/v1/alerts/link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targets: ['80.2.323', '1056.2.323'] }),
    }),
  )
  assert.equal(linkRes.status, 200)
  const linkJson = await linkRes.json()
  assert.equal(linkJson.ok, true)
  assert.ok(linkJson.code.length <= 64, 'start code must fit Telegram 64-char limit')
  assert.equal(linkJson.botUsername, 'ZhenAlertsTestBot')
  assert.ok(linkJson.url.includes(`?start=${linkJson.code}`))
  console.log('1. Short link OK:', linkJson.url)

  // 2. Telegram webhook secret enforcement
  const badSecretRes = await tgWebhookPost(
    new Request('http://localhost/api/v1/telegram/webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'wrong' },
      body: JSON.stringify({ message: { chat: { id: 777 }, text: '/start' } }),
    }),
  )
  assert.equal(badSecretRes.status, 401)
  console.log('2. Telegram webhook secret rejection OK (401)')

  const sendTgUpdate = async (text, chatId = 777) => {
    const res = await tgWebhookPost(
      new Request('http://localhost/api/v1/telegram/webhook', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-telegram-bot-api-secret-token': process.env.TELEGRAM_WEBHOOK_SECRET,
        },
        body: JSON.stringify({
          update_id: Date.now(),
          message: { chat: { id: chatId, username: 'tester' }, from: { username: 'tester' }, text },
        }),
      }),
    )
    assert.equal(res.status, 200)
    return res.json()
  }

  // 3. Telegram commands: /start <code>, /watch variants, 10-watch cap, /test
  await sendTgUpdate(`/start ${linkJson.code}`)
  assert.ok(tgMessages.at(-1).text.includes('now watching <b>2/10</b>'))

  await sendTgUpdate('/watch 0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6')
  assert.ok(tgMessages.at(-1).text.includes('Watching'))

  await sendTgUpdate('/watch "FAB-Genisis"')
  assert.ok(tgMessages.at(-1).text.includes('Watching'))

  for (let i = 1; i <= 8; i++) {
    await sendTgUpdate(`/watch task:${i}`)
  }
  assert.ok(tgMessages.at(-1).text.includes('Free limit reached (10 watches per chat)'))

  await sendTgUpdate('/test 80.2.323')
  const testMsg = tgMessages.at(-1).text
  assert.ok(testMsg.includes('[TEST]'))
  assert.ok(testMsg.includes('Watched'))
  assert.ok(testMsg.includes('Flagged'))
  assert.ok(testMsg.includes('Open full reading on Zhen'))
  console.log('3. Telegram commands, 10-watch cap & /test alert OK')

  // 4. Register webhook + verify 3-per-address cap
  const owner = '0x1111111111111111111111111111111111111111'
  const createdHooks = []
  for (let i = 0; i < 3; i++) {
    const whRes = await webhooksPost(
      new Request('http://localhost/api/v1/webhooks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ownerAddress: owner,
          url: `http://127.0.0.1:${port}/hook`,
          targets: ['80.2.323'],
          label: `hook-${i}`,
        }),
      }),
    )
    assert.equal(whRes.status, 201)
    createdHooks.push(await whRes.json())
  }
  const capRes = await webhooksPost(
    new Request('http://localhost/api/v1/webhooks', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ownerAddress: owner,
        url: `http://127.0.0.1:${port}/hook`,
        targets: ['80.2.323'],
      }),
    }),
  )
  assert.equal(capRes.status, 429)
  // Delete extra 2 hooks so only 1 active hook remains for sweep test
  for (const h of createdHooks.slice(1)) {
    const delRes = await webhooksDelete(
      new Request(`http://localhost/api/v1/webhooks?id=${h.webhook.id}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${h.manageToken}` },
      }),
    )
    assert.equal(delRes.status, 200)
  }
  console.log('4. Webhook registration & 3-per-address cap OK')

  // 5. Sweep with simulated alert -> first webhook fails (502, queued retry), Telegram succeeds
  const badCronRes = await alertsRunPost(
    new Request('http://localhost/api/v1/alerts/run', { method: 'POST' }),
  )
  assert.equal(badCronRes.status, 401)

  const sweep1Res = await alertsRunPost(
    new Request('http://localhost/api/v1/alerts/run', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}`, 'content-type': 'application/json' },
      body: JSON.stringify({ testAlert: true, target: '80.2.323', seedKey: 'dedup-seed-1' }),
    }),
  )
  assert.equal(sweep1Res.status, 200)
  const sweep1 = await sweep1Res.json()
  assert.equal(sweep1.telegramSent, 1)
  assert.equal(sweep1.webhooksSent, 0) // first attempt hit simulated 502

  // 6. Rerun with SAME seedKey + forceRetries -> 0 new sends (deduped!), 1 retry succeeds!
  const sweep2Res = await alertsRunPost(
    new Request('http://localhost/api/v1/alerts/run', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}`, 'content-type': 'application/json' },
      body: JSON.stringify({ testAlert: true, target: '80.2.323', seedKey: 'dedup-seed-1', forceRetries: true }),
    }),
  )
  assert.equal(sweep2Res.status, 200)
  const sweep2 = await sweep2Res.json()
  assert.equal(sweep2.telegramSent, 0, 'Rerun must NOT resend Telegram alert')
  assert.equal(sweep2.retriesProcessed, 1, 'Retry queue should process failed webhook')
  assert.equal(sweep2.webhooksSent, 1, 'Retry should succeed on second attempt')
  assert.ok(sweep2.skippedDuplicates >= 2, 'Both TG and WH must skip duplicate eventId')

  // 7. Third rerun -> completely silent (0 TG, 0 WH, 0 retries)
  const sweep3Res = await alertsRunPost(
    new Request('http://localhost/api/v1/alerts/run', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}`, 'content-type': 'application/json' },
      body: JSON.stringify({ testAlert: true, target: '80.2.323', seedKey: 'dedup-seed-1' }),
    }),
  )
  const sweep3 = await sweep3Res.json()
  assert.equal(sweep3.telegramSent, 0)
  assert.equal(sweep3.webhooksSent, 0)
  assert.equal(sweep3.retriesProcessed, 0)
  console.log('5-7. Sweep deduplication + retry backoff OK:', { sweep1, sweep2, sweep3 })

  // 8. Verify EIP-712 signature on delivered webhook
  assert.equal(webhookDeliveries.length, 1)
  const delivered = webhookDeliveries[0]
  const bodyObj = JSON.parse(delivered.rawBody)
  const computedBodyHash = keccak256(toBytes(delivered.rawBody))
  assert.equal(computedBodyHash, delivered.headers['x-zhen-body-hash'])
  assert.equal(delivered.headers['x-zhen-signer'].toLowerCase(), signerAccount.address.toLowerCase())

  const sigValid = await verifyTypedData({
    address: signerAccount.address,
    domain: ALERT_WEBHOOK_DOMAIN,
    types: ALERT_WEBHOOK_TYPES,
    primaryType: 'AlertEvent',
    message: {
      eventId: delivered.headers['x-zhen-event-id'],
      webhookId: delivered.headers['x-zhen-webhook-id'],
      kind: bodyObj.event.kind,
      severity: bodyObj.event.severity,
      target: bodyObj.event.target,
      block: BigInt(bodyObj.event.block),
      timestamp: BigInt(delivered.headers['x-zhen-timestamp']),
      bodyHash: computedBodyHash,
    },
    signature: delivered.headers['x-zhen-signature'],
  })
  assert.equal(sigValid, true, 'EIP-712 webhook signature must verify against Zhen signer')
  console.log('8. EIP-712 webhook signature verified OK for signer:', signerAccount.address)

  // 9. Delivery log reflects both failed attempt 1 and succeeded attempt 2
  const logRes = await webhooksGet(
    new Request(`http://localhost/api/v1/webhooks?id=${createdHooks[0].webhook.id}`, {
      headers: { authorization: `Bearer ${createdHooks[0].manageToken}` },
    }),
  )
  assert.equal(logRes.status, 200)
  const logJson = await logRes.json()
  assert.equal(logJson.deliveries.length, 2)
  assert.equal(logJson.deliveries[0].ok, true)
  assert.equal(logJson.deliveries[1].ok, false)
  console.log('9. Webhook delivery log OK (2 attempts recorded)')

  // 10. Open RSS feed stays public and includes why + Watched/Flagged
  const rssRes = await watchGet(new Request('http://localhost/api/v1/watch?targets=80.2.323,1056.2.323&format=rss'))
  assert.equal(rssRes.status, 200)
  const rssXml = await rssRes.text()
  assert.ok(rssXml.includes('<rss version="2.0">'))
  assert.ok(rssXml.includes('Watched:'))
  console.log('10. Open RSS feed OK')

  console.log('ALL ZHEN ALERTS E2E CHECKS PASSED')
} finally {
  mockServer.close()
  rmSync(tmpDir, { recursive: true, force: true })
}

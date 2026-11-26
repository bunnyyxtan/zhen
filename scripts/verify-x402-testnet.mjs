#!/usr/bin/env node
// Real X Layer Testnet (eip155:1952) end-to-end verification script for Zhen x402 payments.
// Usage (after populating apps/web/.env.local and starting the local server):
//   node --env-file=apps/web/.env.local scripts/verify-x402-testnet.mjs [http://127.0.0.1:3300]
import assert from 'node:assert/strict'
import { decodePaymentResponseHeader } from '@okxweb3/x402-core/http'
import { ExactEvmScheme } from '@okxweb3/x402-evm/exact/client'
import { wrapFetchWithPayment, x402Client } from '@okxweb3/x402-fetch'
import { privateKeyToAccount } from 'viem/accounts'

const BASE = (process.argv[2] ?? 'http://127.0.0.1:3300').replace(/\/+$/, '')
const BUYER_KEY = process.env.ZHEN_X402_TEST_BUYER_KEY
const ADMIN_TOKEN = process.env.ZHEN_ADMIN_TOKEN

if (!BUYER_KEY || !/^0x[0-9a-fA-F]{64}$/.test(BUYER_KEY)) {
  throw new Error('Set ZHEN_X402_TEST_BUYER_KEY in apps/web/.env.local (use a disposable testnet wallet)')
}
if (!ADMIN_TOKEN) {
  throw new Error('Set ZHEN_ADMIN_TOKEN in apps/web/.env.local to test the runtime launch switch')
}

const buyer = privateKeyToAccount(BUYER_KEY)
const client = new x402Client().register('eip155:1952', new ExactEvmScheme(buyer))
const fetchWithPay = wrapFetchWithPayment(fetch, client)

async function toggleSwitch(enabled) {
  const r = await fetch(`${BASE}/api/v1/admin/switch`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ADMIN_TOKEN}` },
    body: JSON.stringify({ paymentsEnabled: enabled }),
  })
  assert.equal(r.status, 200, `admin switch failed: ${r.status}`)
  const j = await r.json()
  assert.equal(j.paymentsEnabled, enabled)
}

console.log(`Testing against ${BASE} with throwaway buyer ${buyer.address} on eip155:1952`)

// 1. Switch OFF -> both endpoints free
await toggleSwitch(false)
const freeCheck = await fetch(`${BASE}/api/v1/check?name=1056.2.323`)
assert.equal(freeCheck.status, 200)
assert.equal(freeCheck.headers.get('x-zhen-launch-mode'), 'free')
const freeDeep = await fetch(`${BASE}/api/v1/deep-check?name=1056.2.323`)
assert.equal(freeDeep.status, 200)
console.log('ok  Launch switch OFF -> standard & deep checks free')

// 2. Switch ON -> pay $0.02 deep check on eip155:1952
await toggleSwitch(true)
const deepChallenge = await fetch(`${BASE}/api/v1/deep-check?name=1056.2.323`)
assert.equal(deepChallenge.status, 402, 'expected 402 on deep-check when payments enabled')

const paidDeep = await fetchWithPay(`${BASE}/api/v1/deep-check?name=1056.2.323`)
assert.equal(paidDeep.status, 200, `paid deep-check failed: ${paidDeep.status}`)
const deepReceipt = decodePaymentResponseHeader(paidDeep.headers.get('payment-response'))
const deepJson = await paidDeep.json()
assert.ok(deepJson.attestation?.signature, 'missing EIP-712 DeepCheckReceipt signature')
console.log('ok  Paid Deep Check ($0.02 USDt0) tx:', deepReceipt.transaction)

// 3. Exhaust 100 free checks for buyer wallet, then pay $0.005 standard check on eip155:1952
for (let i = 0; i < 100; i++) {
  const r = await fetch(`${BASE}/api/v1/check?name=1056.2.323`, { headers: { 'x-wallet-address': buyer.address } })
  if (r.status === 402) break
  assert.equal(r.status, 200)
}
const stdChallenge = await fetch(`${BASE}/api/v1/check?name=1056.2.323`, { headers: { 'x-wallet-address': buyer.address } })
assert.equal(stdChallenge.status, 402, 'expected 402 after 100 free daily checks')

const paidStd = await fetchWithPay(`${BASE}/api/v1/check?name=1056.2.323`, { headers: { 'x-wallet-address': buyer.address } })
assert.equal(paidStd.status, 200, `paid standard check failed: ${paidStd.status}`)
const stdReceipt = decodePaymentResponseHeader(paidStd.headers.get('payment-response'))
console.log('ok  Paid Standard Check ($0.005 USDt0) tx:', stdReceipt.transaction)

// 4. Verify /usage page shows non-zero paid counts & tx hashes, then toggle switch back OFF if desired
const usagePage = await fetch(`${BASE}/usage`)
assert.equal(usagePage.status, 200)
const html = await usagePage.text()
assert.ok(html.includes(deepReceipt.transaction.slice(0, 10)))
assert.ok(html.includes(stdReceipt.transaction.slice(0, 10)))
await toggleSwitch(false)
console.log('ok  /usage verified and launch switch toggled back OFF')

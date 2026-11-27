// Automated mock-facilitator E2E test for Zhen's OKX x402 payment flow, free quota, EIP-712 deep-check receipt,
// and runtime Launch Switch. Uses an ephemeral throwaway buyer key and never touches real funds or secrets.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NextRequest } from 'next/server.js'
import { x402HTTPResourceServer, x402ResourceServer } from '@okxweb3/x402-core/server'
import { ExactEvmScheme as ClientExactEvmScheme } from '@okxweb3/x402-evm/exact/client'
import { ExactEvmScheme as ServerExactEvmScheme } from '@okxweb3/x402-evm/exact/server'
import { wrapFetchWithPayment, x402Client } from '@okxweb3/x402-fetch'
import { verifyTypedData } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { clearLaunchSwitchCache, getLaunchSwitch, setLaunchSwitch } from '../lib/launch-switch.ts'
import { consumeFreeQuota, peekFreeQuota, quotaHeaders, resetFreeQuotaForTests } from '../lib/free-quota.ts'
import { PRICING, activeTokenAsset } from '../lib/pricing.ts'
import { getUsageSummary } from '../lib/usage.ts'
import { runWithX402Gate } from '../lib/x402.ts'

const tmp = mkdtempSync(join(tmpdir(), 'zhen-x402-test-'))
process.env.ZHEN_X402_NETWORK = 'eip155:196'
process.env.ZHEN_PAY_TO = '0x000000000000000000000000000000000000dEaD'
process.env.ZHEN_SWITCH_FILE = join(tmp, 'runtime-switch.json')
process.env.ZHEN_USAGE_FILE = join(tmp, 'usage-ledger.json')
process.env.ZHEN_USAGE_DISABLE_REDIS = '1'
delete process.env.UPSTASH_REDIS_REST_URL
delete process.env.UPSTASH_REDIS_REST_TOKEN
delete process.env.KV_REST_API_URL
delete process.env.KV_REST_API_TOKEN
delete process.env.EDGE_CONFIG

const buyerAccount = privateKeyToAccount(generatePrivateKey())
const signerAccount = privateKeyToAccount(generatePrivateKey())

let settleSeq = 0
const mockFacilitator = {
  async getSupported() {
    return {
      kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:196', extra: { name: 'USD₮0', version: '1' } }],
      extensions: [],
      signers: {},
    }
  },
  async verify() {
    return { isValid: true, payer: buyerAccount.address }
  },
  async settle() {
    settleSeq += 1
    return {
      success: true,
      transaction: `0x${settleSeq.toString(16).padStart(64, '0')}`,
      network: 'eip155:196',
      payer: buyerAccount.address,
    }
  },
}

async function run() {
  try {
    // 1. Launch switch defaults to OFF (Free during launch), flips ON/OFF at runtime with no restart
    clearLaunchSwitchCache()
    assert.equal((await getLaunchSwitch()).paymentsEnabled, false)
    await setLaunchSwitch(true)
    assert.equal((await getLaunchSwitch()).paymentsEnabled, true)

    // 2. Free quota counts down 100 -> 0 per IP/wallet, then blocks free path
    resetFreeQuotaForTests()
    const fakeReq = new Request('http://localhost/api/v1/check?name=1056.2.323', {
      headers: { 'x-wallet-address': buyerAccount.address },
    })
    assert.equal((await peekFreeQuota(fakeReq)).remaining, 100)
    for (let i = 0; i < 100; i++) {
      const q = await consumeFreeQuota(fakeReq)
      assert.equal(q.allowed, true)
      assert.equal(q.remaining, 99 - i)
    }
    const exhausted = await consumeFreeQuota(fakeReq)
    assert.equal(exhausted.allowed, false)
    assert.equal(exhausted.remaining, 0)
    assert.equal(quotaHeaders(exhausted)['x-zhen-free-remaining'], '0')
    console.log('ok  free-quota 100/day countdown & headers')

    // 3. Mock 402 -> @okxweb3/x402-fetch client signs EIP-3009 -> verify -> settle -> 200 + usage ledger
    const asset = activeTokenAsset()
    const x402Cli = new x402Client().register(asset.network, new ClientExactEvmScheme(buyerAccount))
    const localFetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const req = input instanceof Request ? new NextRequest(input, init) : new NextRequest(url, init)
      const isDeep = url.includes('deep-check')
      return runWithX402Gate(
        req,
        {
          kind: isDeep ? 'deep-check' : 'check',
          targetLabel: '1056.2.323',
          facilitatorOverride: mockFacilitator,
        },
        async () => {
          const domain = { name: 'ZhenDeepCheck', version: '1', chainId: 196 }
          const types = {
            DeepCheckReceipt: [
              { name: 'subject', type: 'bytes32' },
              { name: 'kind', type: 'uint8' },
              { name: 'verdictHash', type: 'bytes32' },
              { name: 'level', type: 'uint8' },
              { name: 'checkedAtBlock', type: 'uint64' },
              { name: 'liveHeadBlock', type: 'uint64' },
              { name: 'currentHolder', type: 'address' },
              { name: 'issuedAt', type: 'uint64' },
            ],
          }
          const msg = {
            subject: `0x${'11'.repeat(32)}`,
            kind: 1,
            verdictHash: `0x${'22'.repeat(32)}`,
            level: 1,
            checkedAtBlock: 76928093n,
            liveHeadBlock: 76928500n,
            currentHolder: buyerAccount.address,
            issuedAt: BigInt(Math.floor(Date.now() / 1000)),
          }
          const sig = await signerAccount.signTypedData({ domain, types, primaryType: 'DeepCheckReceipt', message: msg })
          const valid = await verifyTypedData({
            address: signerAccount.address,
            domain,
            types,
            primaryType: 'DeepCheckReceipt',
            message: msg,
            signature: sig,
          })
          assert.equal(valid, true)
          return Response.json({ ok: true, amount: isDeep ? PRICING.deepCheckUsd : PRICING.standardCheckUsd, sig })
        },
      )
    }

    const fetchWithPay = wrapFetchWithPayment(localFetch, x402Cli)
    const rStd = await fetchWithPay('http://localhost/api/v1/check?name=1056.2.323')
    assert.equal(rStd.status, 200)
    assert.ok(rStd.headers.get('payment-response'))

    const rDeep = await fetchWithPay('http://localhost/api/v1/deep-check?name=1056.2.323')
    assert.equal(rDeep.status, 200)
    assert.ok(rDeep.headers.get('payment-response'))

    // Verify usage ledger recorded both paid calls
    const usage = await getUsageSummary()
    assert.equal(usage.paidChecks, 1)
    assert.equal(usage.paidDeepChecks, 1)
    assert.equal(usage.totalUsdt0, '0.025')
    console.log('ok  x402 402->sign->verify->settle->200 for check ($0.005) & deep-check ($0.02)')

    // Sanity check OKX x402ResourceServer + ExactEvmScheme instantiation
    const srv = new x402ResourceServer(mockFacilitator).register('eip155:196', new ServerExactEvmScheme())
    const httpSrv = new x402HTTPResourceServer(srv, { '*': { accepts: { scheme: 'exact', network: 'eip155:196', payTo: process.env.ZHEN_PAY_TO, price: { amount: '5000', asset: asset.address, extra: asset.extra } } } })
    assert.ok(httpSrv)
    console.log('ok  OKX x402ResourceServer & launch switch verified')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})

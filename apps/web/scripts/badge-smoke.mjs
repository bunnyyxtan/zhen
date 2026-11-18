// Smoke check for POST /api/v1/badge/sign against a running server.
// Usage: node scripts/badge-smoke.mjs <base url> <expected signer address>
// Needs network: it reads the live holder of circuit 30.2.275 from X Layer to build the passing request.
import assert from 'node:assert/strict'
import { getAddress, recoverTypedDataAddress } from 'viem'

const [base = 'http://localhost:3301', expectedSigner] = process.argv.slice(2)
const url = `${base}/api/v1/badge/sign`
const RPC = process.env.ZHEN_RPC ?? 'https://rpc.xlayer.tech'
const PROCESSOR_275 = '0xb04eb79d1a5eecaabaaff7b77d7c27578ee693ff'

async function post(body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
  return { status: res.status, json: await res.json() }
}

async function holderOf(processor, id) {
  const data = `0x6352211e${id.toString(16).padStart(64, '0')}`
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: processor, data }, 'latest'] }),
  })
  return `0x${(await res.json()).result.slice(-40)}`
}

const stranger = '0x000000000000000000000000000000000000beef'
const cases = [
  ['not the holder', JSON.stringify({ name: '30.2.275', seller: stranger }), 403],
  ['danger verdict', JSON.stringify({ name: '1961.2.323', seller: stranger }), 422],
  ['bad seller', JSON.stringify({ processor: PROCESSOR_275, seller: '0xbeef' }), 400],
  ['bare netlist', JSON.stringify({ netlistId: `0x${'11'.repeat(32)}`, seller: stranger }), 400],
  ['not json', 'not json', 400],
  ['checksummed processor, not the holder', JSON.stringify({ processor: getAddress(PROCESSOR_275), id: 30, seller: stranger }), 403],
  ['oversized body', JSON.stringify({ name: '30.2.275', seller: stranger, pad: 'x'.repeat(4096) }), 413],
]
for (const [name, body, status] of cases) {
  const r = await post(body)
  assert.equal(r.status, status, `${name}: ${JSON.stringify(r.json)}`)
  console.log(`ok  ${name} -> ${r.status} ${r.json.error}`)
}

const mixed = await fetch(`${base}/api/v1/check?processor=${getAddress(PROCESSOR_275)}&id=30`)
assert.equal(mixed.status, 200, 'check route must accept a checksummed processor')
console.log('ok  check route, checksummed processor -> 200')

const holder = await holderOf(PROCESSOR_275, 30)
const r = await post(JSON.stringify({ name: '30.2.275', seller: holder }))
assert.equal(r.status, 200, JSON.stringify(r.json))
const v = r.json.verdict
const message = { ...v, checkedAtBlock: BigInt(v.checkedAtBlock), nonce: BigInt(v.nonce), deadline: BigInt(v.deadline) }
const signer = await recoverTypedDataAddress({
  domain: { name: 'ZhenRegistry', version: '1', chainId: r.json.chainId, verifyingContract: r.json.registry },
  types: {
    Verdict: [
      { name: 'subject', type: 'bytes32' },
      { name: 'kind', type: 'uint8' },
      { name: 'verdictHash', type: 'bytes32' },
      { name: 'level', type: 'uint8' },
      { name: 'checkedAtBlock', type: 'uint64' },
      { name: 'seller', type: 'address' },
      { name: 'nonce', type: 'uint256' },
      { name: 'deadline', type: 'uint64' },
    ],
  },
  primaryType: 'Verdict',
  message,
  signature: r.json.signature,
})
if (expectedSigner) assert.equal(signer.toLowerCase(), expectedSigner.toLowerCase())
assert.equal(v.seller, holder.toLowerCase())
assert.deepEqual(r.json.attest, { processor: PROCESSOR_275, id: '30' })
assert.ok(Number(v.deadline) - Date.now() / 1000 <= 15 * 60 + 5)
console.log(`ok  holder ${holder} -> 200, signed by ${signer}, level ${v.level}, kind ${v.kind}, block ${v.checkedAtBlock}`)

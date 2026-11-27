#!/usr/bin/env node
// Verifies a deployed ZhenAnchor on Sourcify v2 (X Layer, chain 196, keyless), the same way ZhenRegistry was verified.
// Uses the exact standard-json input that produced the deployed bytecode (contracts/anchor/zhen-anchor-build.json).
// Usage: node contracts/scripts/verify-anchor-sourcify.mjs <contractAddress> <deployTxHash>
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const build = JSON.parse(readFileSync(resolve(HERE, '../anchor/zhen-anchor-build.json'), 'utf8'))
const [address, txHash] = process.argv.slice(2)
if (!/^0x[0-9a-fA-F]{40}$/.test(address ?? '') || !/^0x[0-9a-fA-F]{64}$/.test(txHash ?? '')) {
  console.error('usage: verify-anchor-sourcify.mjs <contractAddress> <deployTxHash>')
  process.exit(1)
}

const CHAIN_ID = 196
const BASE = 'https://sourcify.dev/server/v2'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const existing = await (await fetch(`${BASE}/contract/${CHAIN_ID}/${address}`)).json()
if (existing.match) {
  console.log('Sourcify: already verified ->', existing.match)
  process.exit(0)
}

const res = await fetch(`${BASE}/verify/${CHAIN_ID}/${address}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    stdJsonInput: build.standardJsonInput,
    compilerVersion: build.compilerVersion,
    contractIdentifier: build.contractIdentifier,
    creationTransactionHash: txHash,
  }),
})
const job = await res.json()
console.log('Sourcify submit HTTP:', res.status, JSON.stringify(job))
if (res.status === 202 && job.verificationId) {
  for (let i = 0; i < 20; i++) {
    await sleep(3000)
    const poll = await (await fetch(`${BASE}/verify/${job.verificationId}`)).json()
    console.log(`poll #${i + 1}:`, JSON.stringify(poll))
    if (poll.isJobCompleted) break
  }
}
const after = await (await fetch(`${BASE}/contract/${CHAIN_ID}/${address}`)).json()
console.log('Sourcify final match:', after.match ?? 'none', `https://repo.sourcify.dev/${CHAIN_ID}/${address}`)
process.exit(after.match === 'exact_match' ? 0 : 1)

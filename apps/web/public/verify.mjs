#!/usr/bin/env node
// Verify a Zhen verdict yourself, without trusting Zhen's server.
//
//   node scripts/verify.mjs <circuit|processor> [--api https://usezhen.xyz] [--anchor 0x...] [--rpc https://rpc.xlayer.tech]
//   node scripts/verify.mjs --file response.json --anchor 0x... [--rpc ...]
//
// It takes the verdict and its Merkle proof from /api/v1/check (or a saved response), recomputes the verdict's leaf
// on its own, folds the proof, and compares the result with the root the ZhenAnchor contract holds on X Layer for that
// snapshot block. Exit code 0 means the verdict is in the anchored root; anything else means it is not.
//
// Pin --anchor to the ZhenAnchor address you trust (published in the README and on /status). Without it the script uses
// the address in the API response and warns, because a server could point you at a contract of its own.
//
// Needs one dependency: npm install @noble/hashes. This re-implements the hashing independently of @zhen/core on purpose.

import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { keccak_256 } from '@noble/hashes/sha3.js'

const SEL_ROOT_AT = '0xeaa38b41' // ZhenAnchor.rootAt(uint64)
const ZERO_ROOT = `0x${'00'.repeat(32)}`

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: 'string', default: 'https://usezhen.xyz' },
    anchor: { type: 'string' },
    rpc: { type: 'string', default: 'https://rpc.xlayer.tech' },
    file: { type: 'string' },
  },
})

const enc = new TextEncoder()
const toHex = (b) => `0x${Buffer.from(b).toString('hex')}`
const fromHex = (h) => Uint8Array.from(Buffer.from(h.replace(/^0x/, ''), 'hex'))
const cat = (...parts) => Buffer.concat(parts.map((p) => Buffer.from(p)))
const k = (bytes) => toHex(keccak_256(bytes))
const word = (n) => Buffer.from(BigInt(n).toString(16).padStart(64, '0'), 'hex')
const addr = (a) => {
  const raw = fromHex(a)
  if (raw.length !== 20) throw new Error(`not an address: ${a}`)
  return cat(Buffer.alloc(12), raw)
}

function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') {
    const e = Object.entries(v).filter(([, x]) => x !== undefined)
    return `{${e.sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, x]) => `${JSON.stringify(key)}:${canonical(x)}`).join(',')}}`
  }
  return JSON.stringify(v)
}

function subjectId(s) {
  if (s.kind === 'processor') return toHex(addr(s.address))
  if (s.kind === 'circuit') return k(cat(word(1), addr(s.processor), word(s.id)))
  throw new Error(`subject kind "${s.kind}" is not anchored`)
}

function verdictHash(v, scheme) {
  const legacy = scheme === 'zhen-merkle-v1'
  const signed = {
    v: legacy ? 1 : 2,
    subject: v.subject,
    level: v.level,
    checkedAtBlock: v.checkedAtBlock,
    findings: v.findings.map((f) =>
      legacy ? { code: f.code, severity: f.severity, data: f.data } : { code: f.code, severity: f.severity, title: f.title ?? '', detail: f.detail ?? '', data: f.data },
    ),
  }
  return k(enc.encode(canonical(signed)))
}

const leaf = (sid, vh) => k(cat(Buffer.from([0]), fromHex(sid), fromHex(vh)))
const pair = (a, b) => {
  const [lo, hi] = a.toLowerCase() < b.toLowerCase() ? [a, b] : [b, a]
  return k(cat(Buffer.from([1]), fromHex(lo), fromHex(hi)))
}

async function rootOnChain(rpc, address, block) {
  const res = await fetch(rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: address, data: `${SEL_ROOT_AT}${word(block).toString('hex')}` }, 'latest'] }),
  })
  const body = await res.json()
  if (typeof body.result !== 'string') throw new Error(`eth_call failed: ${JSON.stringify(body.error ?? body)}`)
  const r = body.result.toLowerCase()
  return r === ZERO_ROOT || r === '0x' ? undefined : r
}

function fail(msg) {
  process.stdout.write(`FAIL  ${msg}\n`)
  process.exit(1)
}

async function main() {
  let response
  if (values.file) {
    response = JSON.parse(readFileSync(values.file, 'utf8'))
  } else {
    const [a, b] = positionals
    if (!a) throw new Error('usage: verify.mjs <name like 1648.2.323 | processor [id]> | --file response.json')
    const q = /^\d+\.2\.\d+$/.test(a) ? `name=${encodeURIComponent(a)}` : `processor=${a}${b ? `&id=${b}` : ''}`
    response = await (await fetch(`${values.api}/api/v1/check?${q}`)).json()
  }
  if (!response.ok) fail(`API did not return a verdict: ${response.error ?? 'unknown error'}`)
  const { verdict, proof, anchor } = response
  if (!proof) fail('this answer carries no proof (anchoring is off, or the verdict is newer than the snapshot)')

  const sid = subjectId(verdict.subject)
  const vh = verdictHash(verdict, proof.scheme)
  const l = leaf(sid, vh)
  process.stdout.write(`subject   ${sid}\nverdict   ${vh}\nleaf      ${l}\n`)
  if (sid !== proof.subjectId.toLowerCase() || vh !== proof.verdictHash.toLowerCase() || l !== proof.leaf.toLowerCase()) {
    fail('the verdict in the response does not hash to the leaf the proof claims')
  }
  if (verdict.checkedAtBlock !== proof.snapshotBlock) fail('verdict block and proof snapshot block differ')

  let h = l
  for (const s of proof.proof) h = pair(h, s)
  if (h !== proof.root.toLowerCase()) fail(`proof folds to ${h}, not the claimed root ${proof.root}`)
  process.stdout.write(`root      ${proof.root}  (proof of ${proof.proof.length} hashes checks out)\n`)

  const anchorAddress = (values.anchor ?? anchor?.address ?? '').toLowerCase()
  if (!anchorAddress) fail('no anchor contract: pass --anchor 0x... (the response named none)')
  if (!values.anchor) process.stdout.write('WARN  --anchor not pinned: using the address from the API response\n')
  const onChain = await rootOnChain(values.rpc, anchorAddress, proof.snapshotBlock)
  if (!onChain) fail(`no root anchored on-chain for snapshot block ${proof.snapshotBlock} at ${anchorAddress}`)
  if (onChain !== proof.root.toLowerCase()) fail(`on-chain root ${onChain} differs from the proof's root`)
  process.stdout.write(`PASS  verdict is in the root anchored at ${anchorAddress} for block ${proof.snapshotBlock}\n`)
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)))

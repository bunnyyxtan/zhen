import 'server-only'
import { randomBytes } from 'node:crypto'
import { privateKeyToAccount } from 'viem/accounts'
import type { Address, Hex, LocalAccount } from 'viem'
import { JsonRpc, SEL, XLAYER_CHAIN_ID } from '@zhen/indexer'
import { registryDomain } from './badge-typed'
import type { RegistryDomain } from './badge-typed'

/** A signature is good for 15 minutes; the seller submits it straight away from the badge page. */
export const SIGNATURE_TTL_SECONDS = 15 * 60

export interface BadgeConfig {
  account: LocalAccount
  domain: RegistryDomain
}

/**
 * The signer key and registry address come only from server env (ZHEN_SIGNER_KEY, ZHEN_REGISTRY_ADDRESS).
 * Returns null when either is missing or malformed, so the route refuses instead of signing. The key is never
 * logged or echoed.
 */
export function badgeConfig(): BadgeConfig | null {
  const key = process.env.ZHEN_SIGNER_KEY
  const registry = process.env.ZHEN_REGISTRY_ADDRESS
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) return null
  if (!registry || !/^0x[0-9a-fA-F]{40}$/.test(registry)) return null
  return { account: privateKeyToAccount(key as Hex), domain: registryDomain(XLAYER_CHAIN_ID, registry as Address) }
}

export function freshNonce(): bigint {
  return BigInt(`0x${randomBytes(32).toString('hex')}`)
}

export function deadlineFromNow(nowMs: number = Date.now()): bigint {
  return BigInt(Math.floor(nowMs / 1000) + SIGNATURE_TTL_SECONDS)
}

let rpc: JsonRpc | undefined

/** The circuit's holder right now, read live: the snapshot's owner column can be stale. Throws on revert or RPC failure. */
export async function currentHolder(processor: string, id: number): Promise<string> {
  rpc ??= new JsonRpc({ url: process.env.ZHEN_RPC ?? 'https://rpc.xlayer.tech', maxBatch: 10 })
  const data = `${SEL.ownerOf}${id.toString(16).padStart(64, '0')}`
  const word = await rpc.call<string>('eth_call', [{ to: processor, data }, 'latest'])
  if (!/^0x[0-9a-fA-F]{64}$/.test(word)) throw new Error('unexpected ownerOf result')
  return `0x${word.slice(-40)}`.toLowerCase()
}

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 10
const hits = new Map<string, number[]>()

/** ponytail: per-instance memory, so the limit is per server process; move to a shared store if abuse shows up. */
export function rateLimited(key: string, now: number = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(key, recent)
    return true
  }
  hits.set(key, [...recent, now])
  return false
}

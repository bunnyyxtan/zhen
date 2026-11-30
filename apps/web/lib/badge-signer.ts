import 'server-only'
import { randomBytes } from 'node:crypto'
import { getAddress, isAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import type { Hex, LocalAccount } from 'viem'
import { JsonRpc, SEL, XLAYER_CHAIN_ID } from '@zhen/indexer'
import { registryDomain } from './badge-typed'
import { REGISTRY_ADDRESS } from './registry-abi'
import type { RegistryDomain } from './badge-typed'

/** A signature is good for 15 minutes; the seller submits it straight away from the badge page. */
export const SIGNATURE_TTL_SECONDS = 15 * 60

export interface BadgeConfig {
  account: LocalAccount
  domain: RegistryDomain
}

/**
 * The signer key comes only from server env (ZHEN_SIGNER_KEY); the registry is the deployed one unless
 * ZHEN_REGISTRY_ADDRESS overrides it. Returns null when the key is missing or either is malformed, so the route
 * refuses instead of signing. The key is never logged or echoed.
 */
export function badgeConfig(): BadgeConfig | null {
  const key = process.env.ZHEN_SIGNER_KEY
  const registry = process.env.ZHEN_REGISTRY_ADDRESS ?? REGISTRY_ADDRESS
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) return null
  // strict: a mixed-case address must carry a valid checksum, so a typo cannot point badges at the wrong contract
  if (!registry || !isAddress(registry, { strict: true })) return null
  return { account: privateKeyToAccount(key as Hex), domain: registryDomain(XLAYER_CHAIN_ID, getAddress(registry)) }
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
  const url = process.env.ZHEN_RPC ?? 'https://rpc.xlayer.tech'
  // The holder read decides who gets a signature, so only an https endpoint is trusted for it.
  if (!url.startsWith('https://')) throw new Error('ZHEN_RPC must be an https URL')
  rpc ??= new JsonRpc({ url, maxBatch: 10 })
  const data = `${SEL.ownerOf}${id.toString(16).padStart(64, '0')}`
  const word = await rpc.call<string>('eth_call', [{ to: processor, data }, 'latest'])
  if (!/^0x[0-9a-fA-F]{64}$/.test(word)) throw new Error('unexpected ownerOf result')
  return `0x${word.slice(-40)}`.toLowerCase()
}

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 10
const MAX_KEYS = 10_000
const hits = new Map<string, number[]>()

/**
 * ponytail: per-instance memory keyed on x-forwarded-for, so it is per server process and only as honest as the
 * proxy that sets the header (the Cloudflare Worker sets it from the visitor's address). Container restarts reset it; move to a shared store if abuse shows up.
 */
export function rateLimited(key: string, now: number = Date.now()): boolean {
  if (hits.size > MAX_KEYS) hits.clear() // bounded memory when keys are spoofed
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(key, recent)
    return true
  }
  hits.set(key, [...recent, now])
  return false
}

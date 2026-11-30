import 'server-only'
import { createPublicClient, fallback, formatEther, getAddress, http, isAddress } from 'viem'
import type { Address, Hex } from 'viem'
import { xLayer } from 'viem/chains'
import { REGISTRY_ABI, REGISTRY_ADDRESS } from './registry-abi'
import type { BadgeView } from './registry-abi'

/** The badge lookup must never hold up a verdict page. */
const TIMEOUT_MS = 4000
const CACHE_MS = 60_000
/** A failed read is remembered briefly, so an RPC outage costs one slow page, not every page. */
const FAIL_CACHE_MS = 30_000

export function registryAddress(): Address {
  const env = process.env.ZHEN_REGISTRY_ADDRESS
  return env && isAddress(env, { strict: true }) ? getAddress(env) : REGISTRY_ADDRESS
}

// The configured RPC first, then the public one, so a private endpoint that is slow or refuses a call never reads as "could not read".
const PUBLIC_RPC = 'https://rpc.xlayer.tech'
const client = createPublicClient({
  chain: xLayer,
  transport: fallback(
    [process.env.ZHEN_RPC, PUBLIC_RPC].filter((u): u is string => Boolean(u)).map((u) => http(u, { timeout: TIMEOUT_MS, retryCount: 1, retryDelay: 300 })),
  ),
})

// ponytail: per-instance cache; a fresh badge shows within a minute on a warm instance, at once on a cold one.
const cache = new Map<string, { at: number; value: BadgeView | null | undefined }>()
const seen = new Map<Hex, BadgeView>()

export function seenBadges(): Map<Hex, BadgeView> {
  return new Map(seen)
}

/**
 * The subject's badge on ZhenRegistry: null when there is none. undefined when X Layer could not be read in time,
 * so the page says nothing rather than something wrong.
 */
export async function readBadge(subject: Hex): Promise<BadgeView | null | undefined> {
  const hit = cache.get(subject)
  if (hit && Date.now() - hit.at < (hit.value === undefined ? FAIL_CACHE_MS : CACHE_MS)) return hit.value
  if (cache.size > 5000) cache.clear()
  try {
    const address = registryAddress()
    const b = await client.readContract({ address, abi: REGISTRY_ABI, functionName: 'badgeOf', args: [subject] })
    // Most subjects have no badge: only then is the second call (the live holder check) worth making.
    const value: BadgeView | null =
      b.seller === '0x0000000000000000000000000000000000000000'
        ? null
        : {
            seller: b.seller.toLowerCase(),
            checkedAtBlock: Number(b.checkedAtBlock),
            issuedAtBlock: Number(b.issuedAtBlock),
            level: b.level === 0 ? 'clear' : 'caution',
            revoked: b.revoked,
            active: await client.readContract({ address, abi: REGISTRY_ABI, functionName: 'isVerified', args: [subject] }),
          }
    cache.set(subject, { at: Date.now(), value })
    if (value) {
      if (seen.size > 100) seen.clear()
      seen.set(subject.toLowerCase() as Hex, value)
    }
    return value
  } catch {
    cache.set(subject, { at: Date.now(), value: undefined })
    return undefined
  }
}

/** Read up to 50 subjects concurrently from cache or X Layer, returning a Map keyed by lowercase subject hash. */
export async function readBadgesMap(subjects: readonly Hex[]): Promise<Map<Hex, BadgeView | null | undefined>> {
  const list = subjects.slice(0, 50)
  const entries = await Promise.all(list.map(async (s) => [s.toLowerCase() as Hex, await readBadge(s)] as const))
  return new Map(entries)
}

let feeHit: { at: number; value: string | undefined } | undefined

/**
 * The registry's badge fee in OKB ("0" while badges are free), read live so the page always matches what the wallet
 * will ask for. undefined when X Layer could not be read in time.
 */
export async function readFee(): Promise<string | undefined> {
  if (feeHit && Date.now() - feeHit.at < (feeHit.value === undefined ? FAIL_CACHE_MS : CACHE_MS)) return feeHit.value
  try {
    const fee = await client.readContract({ address: registryAddress(), abi: REGISTRY_ABI, functionName: 'fee' })
    feeHit = { at: Date.now(), value: formatEther(fee) }
  } catch {
    feeHit = { at: Date.now(), value: undefined }
  }
  return feeHit.value
}

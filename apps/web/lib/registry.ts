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

/**
 * Read up to 50 subjects at once. The uncached ones go out as two multicalls (their badges, then isVerified for the
 * few that have one), so a wallet with fifty circuits costs two RPC calls, not fifty.
 */
export async function readBadgesMap(subjects: readonly Hex[]): Promise<Map<Hex, BadgeView | null | undefined>> {
  const list = subjects.slice(0, 50)
  const out = new Map<Hex, BadgeView | null | undefined>()
  const todo: Hex[] = []
  for (const s of list) {
    const hit = cache.get(s)
    if (hit && Date.now() - hit.at < (hit.value === undefined ? FAIL_CACHE_MS : CACHE_MS)) out.set(s.toLowerCase() as Hex, hit.value)
    else todo.push(s)
  }
  if (todo.length === 0) return out
  const address = registryAddress()
  try {
    const badges = await client.multicall({ contracts: todo.map((subject) => ({ address, abi: REGISTRY_ABI, functionName: 'badgeOf', args: [subject] }) as const), allowFailure: true })
    const held = todo.map((subject, i) => ({ subject, result: badges[i] })).filter((x) => x.result?.status === 'success' && x.result.result.seller !== '0x0000000000000000000000000000000000000000')
    const verified = held.length
      ? await client.multicall({ contracts: held.map((x) => ({ address, abi: REGISTRY_ABI, functionName: 'isVerified', args: [x.subject] }) as const), allowFailure: true })
      : []
    todo.forEach((subject, i) => {
      const r = badges[i]
      const key = subject.toLowerCase() as Hex
      if (!r || r.status !== 'success') {
        cache.set(subject, { at: Date.now(), value: undefined })
        out.set(key, undefined)
        return
      }
      const b = r.result
      let value: BadgeView | null = null
      if (b.seller !== '0x0000000000000000000000000000000000000000') {
        const v = verified[held.findIndex((x) => x.subject === subject)]
        value = {
          seller: b.seller.toLowerCase(),
          checkedAtBlock: Number(b.checkedAtBlock),
          issuedAtBlock: Number(b.issuedAtBlock),
          level: b.level === 0 ? 'clear' : 'caution',
          revoked: b.revoked,
          active: v?.status === 'success' ? Boolean(v.result) : false,
        }
        if (seen.size > 100) seen.clear()
        seen.set(key, value)
      }
      cache.set(subject, { at: Date.now(), value })
      out.set(key, value)
    })
  } catch {
    // One failed batch: fall back to reading each subject on its own, as before.
    const entries = await Promise.all(todo.map(async (s) => [s.toLowerCase() as Hex, await readBadge(s)] as const))
    for (const [k, v] of entries) out.set(k, v)
  }
  return out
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

import 'server-only'
import { JsonRpc, TOPIC_ATTESTED, TOPIC_REVOKED } from '@zhen/indexer'
import type { BadgeRow } from '@zhen/indexer'
import type { Hex } from 'viem'
import { badgeFreshness, currentLevel } from './badge-freshness'
import { indexDb } from './index-db'
import { pathFor } from './public-verdict'
import { readBadgesMap, registryAddress, seenBadges } from './registry'
import { hasRedis, redisCmd, redisPipeline } from './upstash'

export interface BadgeEntry {
  readonly subject: Hex
  readonly kind: 'circuit' | 'processor' | 'netlist'
  readonly label: string
  readonly sub: string
  readonly href: string | null
  readonly seller: string
  readonly level: 'clear' | 'caution'
  /** Today's verdict level, and whether it is worse than the level the badge was recorded at. */
  readonly currentLevel: 'clear' | 'caution' | 'danger' | undefined
  readonly stale: boolean
  readonly checkedAtBlock: number
  readonly issuedAtBlock: number
  readonly revoked: boolean
  readonly active: boolean | undefined
  readonly tx: string | null
}

const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

const tailRpc = new JsonRpc({
  url: process.env.ZHEN_RPC ?? 'https://rpc.xlayer.tech',
  maxBatch: 10,
  minIntervalMs: 0,
  maxRetries: 0,
  fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(2500) }),
})

let tailHit: { at: number; items: { subject: Hex; tx: string }[] } | undefined

async function recentRegistrySubjects(): Promise<{ subject: Hex; tx: string }[]> {
  if (tailHit && Date.now() - tailHit.at < 30_000) return tailHit.items
  try {
    const head = Number(BigInt(await tailRpc.call<string>('eth_blockNumber', [])))
    const from = Math.max(76_225_074, head - 999)
    const calls = []
    for (let s = from; s <= head; s += 100) {
      calls.push({
        method: 'eth_getLogs',
        params: [
          {
            fromBlock: `0x${s.toString(16)}`,
            toBlock: `0x${Math.min(head, s + 99).toString(16)}`,
            address: registryAddress().toLowerCase(),
            topics: [[TOPIC_ATTESTED, TOPIC_REVOKED]],
          },
        ],
      })
    }
    const res = await tailRpc.batch(calls)
    const found = new Map<Hex, string>()
    for (const r of res) {
      if (!r.ok) continue
      for (const log of r.result as { topics: string[]; transactionHash: string }[]) {
        const sub = log.topics[1]?.toLowerCase() as Hex | undefined
        if (sub) found.set(sub, log.transactionHash.toLowerCase())
      }
    }
    const items = [...found.entries()].map(([subject, tx]) => ({ subject, tx }))
    tailHit = { at: Date.now(), items }
    return items
  } catch {
    return tailHit?.items ?? []
  }
}

function indexedBadges(): BadgeRow[] {
  const db = indexDb()
  const hasTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'badges'").get()
  if (!hasTable) return []
  return db.prepare('SELECT * FROM badges ORDER BY issued_block DESC LIMIT 200').all() as unknown as BadgeRow[]
}

/**
 * All ZhenRegistry badges from the SQLite index merged with live tail logs (last 1,000 blocks) and recently seen
 * badges, enriched with live `isVerified()` state from X Layer.
 */
export async function listBadges(): Promise<BadgeEntry[]> {
  const db = indexDb()
  const rows = indexedBadges()
  const bySub = new Map<Hex, { row?: BadgeRow; tx: string | null }>()
  for (const r of rows) bySub.set(r.subject.toLowerCase() as Hex, { row: r, tx: r.tx })

  const [tail] = await Promise.all([recentRegistrySubjects()])
  for (const t of tail) {
    if (!bySub.has(t.subject)) bySub.set(t.subject, { tx: t.tx })
  }
  for (const sub of seenBadges().keys()) {
    if (!bySub.has(sub)) bySub.set(sub, { tx: null })
  }

  const subjects = [...bySub.keys()].slice(0, 50)
  const liveMap = await readBadgesMap(subjects)
  const procByAddress = new Map(
    (db.prepare('SELECT address, name, idx FROM processors').all() as { address: string; name: string | null; idx: number }[]).map((p) => [
      p.address,
      p,
    ]),
  )

  const out: BadgeEntry[] = []
  for (const sub of subjects) {
    const meta = bySub.get(sub)!
    const row = meta.row
    const live = liveMap.get(sub)
    if (live === null && !row) continue

    const kindNum = row?.kind ?? (live ? 1 : 1)
    const kind: BadgeEntry['kind'] = kindNum === 3 ? 'processor' : kindNum === 2 ? 'netlist' : 'circuit'
    const proc = row?.processor ? procByAddress.get(row.processor) : undefined
    let label = short(sub)
    let subText = kind === 'processor' ? 'Processor' : 'Circuit'
    let href: string | null = null

    if (kind === 'circuit' && row?.processor && row.circuit_id != null) {
      label = `${proc?.name || 'Processor'} #${row.circuit_id}`
      subText = proc ? `${row.circuit_id}.2.${proc.idx}` : `${short(row.processor)} #${row.circuit_id}`
      href = pathFor({ kind: 'circuit', processor: row.processor, id: row.circuit_id })
    } else if (sub.startsWith('0x000000000000000000000000')) {
      const addr = `0x${sub.slice(-40)}`
      const p = procByAddress.get(addr)
      label = p?.name || short(addr)
      subText = short(addr)
      href = pathFor({ kind: 'processor', address: addr })
    }

    const seller = live?.seller ?? row?.seller ?? '0x0000000000000000000000000000000000000000'
    const level: 'clear' | 'caution' = live?.level ?? (row?.level === 0 ? 'clear' : 'caution')
    const checkedAtBlock = live?.checkedAtBlock ?? row?.checked_block ?? 0
    const issuedAtBlock = live?.issuedAtBlock ?? row?.issued_block ?? 0
    const revoked = live?.revoked ?? row?.revoked === 1
    const active = live ? live.active : undefined

    const now =
      kind === 'circuit' && row?.processor && row.circuit_id != null
        ? currentLevel({ kind: 'circuit', processor: row.processor, id: row.circuit_id })
        : kind === 'processor' && sub.startsWith('0x000000000000000000000000')
          ? currentLevel({ kind: 'processor', address: `0x${sub.slice(-40)}` })
          : undefined

    out.push({
      subject: sub,
      kind,
      label,
      sub: subText,
      href,
      seller,
      level,
      currentLevel: now,
      stale: badgeFreshness(level, now) === 'stale',
      checkedAtBlock,
      issuedAtBlock,
      revoked,
      active,
      tx: meta.tx,
    })
  }

  return out.sort((a, b) => b.issuedAtBlock - a.issuedAtBlock)
}

const REGISTRY_DEPLOY_BLOCK = 76_225_074
let badgeCountHit: { at: number; count: number } | undefined

/**
 * Counts unique on-chain `Attested` badge mints on ZhenRegistry, seeded from the SQLite index and
 * incrementally scanned from X Layer logs into Upstash Redis so the 25-free-badge cap never resets on a redeploy.
 */
export async function countOnChainBadges(): Promise<number> {
  if (badgeCountHit && Date.now() - badgeCountHit.at < 15_000) return badgeCountHit.count

  const rows = indexedBadges()
  const maxDbBlock = rows.reduce((m, r) => Math.max(m, r.issued_block), REGISTRY_DEPLOY_BLOCK - 1)
  let fromBlock = maxDbBlock + 1

  if (hasRedis()) {
    const rawLast = await redisCmd<string | number | null>('GET', 'zhen:badges:last_block')
    if (rawLast !== null && Number.isFinite(Number(rawLast))) {
      fromBlock = Math.max(fromBlock, Number(rawLast) + 1)
    } else if (rows.length > 0) {
      await redisPipeline([
        ['SADD', 'zhen:badges:subjects', ...rows.map((r) => r.subject.toLowerCase())],
        ['SET', 'zhen:badges:last_block', maxDbBlock],
      ])
    }
  }

  const newSubjects: string[] = []
  let scannedTo = fromBlock - 1
  try {
    const head = Number(BigInt(await tailRpc.call<string>('eth_blockNumber', [])))
    const to = Math.min(head, fromBlock + 1999)
    const calls = []
    for (let s = fromBlock; s <= to; s += 100) {
      calls.push({
        method: 'eth_getLogs',
        params: [
          {
            fromBlock: `0x${s.toString(16)}`,
            toBlock: `0x${Math.min(to, s + 99).toString(16)}`,
            address: registryAddress().toLowerCase(),
            topics: [[TOPIC_ATTESTED]],
          },
        ],
      })
    }
    if (calls.length > 0) {
      const res = await tailRpc.batch(calls)
      let allOk = true
      for (const r of res) {
        if (!r.ok) {
          allOk = false
          continue
        }
        for (const log of r.result as { topics: string[] }[]) {
          const sub = log.topics[1]?.toLowerCase()
          if (sub) newSubjects.push(sub)
        }
      }
      if (allOk) scannedTo = to
    }
  } catch {
    // Use existing indexed/cached count if RPC is temporarily unreachable.
  }

  if (hasRedis()) {
    const cmds: (string | number)[][] = []
    if (newSubjects.length > 0) cmds.push(['SADD', 'zhen:badges:subjects', ...newSubjects])
    if (scannedTo >= fromBlock) cmds.push(['SET', 'zhen:badges:last_block', scannedTo])
    if (cmds.length > 0) await redisPipeline(cmds)
    const count = await redisCmd<number>('SCARD', 'zhen:badges:subjects')
    if (typeof count === 'number') {
      badgeCountHit = { at: Date.now(), count }
      return count
    }
  }

  const union = new Set(rows.map((r) => r.subject.toLowerCase()))
  for (const s of newSubjects) union.add(s)
  for (const s of seenBadges().keys()) union.add(s.toLowerCase())
  badgeCountHit = { at: Date.now(), count: union.size }
  return union.size
}

import 'server-only'
import { JsonRpc, TOPIC_ATTESTED, TOPIC_REVOKED } from '@zhen/indexer'
import type { BadgeRow } from '@zhen/indexer'
import type { Hex } from 'viem'
import { indexDb } from './index-db'
import { pathFor } from './public-verdict'
import { readBadgesMap, registryAddress, seenBadges } from './registry'

export interface BadgeEntry {
  readonly subject: Hex
  readonly kind: 'circuit' | 'processor' | 'netlist'
  readonly label: string
  readonly sub: string
  readonly href: string | null
  readonly seller: string
  readonly level: 'clear' | 'caution'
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

    out.push({
      subject: sub,
      kind,
      label,
      sub: subText,
      href,
      seller,
      level,
      checkedAtBlock,
      issuedAtBlock,
      revoked,
      active,
      tx: meta.tx,
    })
  }

  return out.sort((a, b) => b.issuedAtBlock - a.issuedAtBlock)
}

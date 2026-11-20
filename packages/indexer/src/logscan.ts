import type { DatabaseSync } from 'node:sqlite'
import { getMeta, setMeta, transaction } from './db.js'
import type { JsonRpc, RpcCall } from './rpc.js'
import { PROCESSOR_FACTORY, TOPIC_TRANSFER } from './tapeout.js'

/** Block the TapeOut factory was deployed at on X Layer (binary search on eth_getCode). Nothing exists before it. */
export const FACTORY_CREATED_BLOCK = 70_995_047

/** rpc.xlayer.tech rejects eth_getLogs ranges over 100 blocks. */
const WINDOW = 100

interface RawLog {
  address: string
  topics: string[]
  data: string
  blockNumber: string
  transactionHash: string
  logIndex: string
}

export interface ScanReport {
  from: number
  to: number
  transfers: number
  factoryLogs: number
}

const hex = (n: number): string => `0x${n.toString(16)}`
const topicAddress = (t: string): string => `0x${t.slice(-40)}`.toLowerCase()

/**
 * Read every circuit Transfer (mints included) on the indexed processors and every factory log, from where the last
 * scan stopped (meta 'logs_block') up to `to`. Each RPC client in `rpcs` is one worker taking chunks in parallel.
 * Resumable: meta 'logs_block' only advances to the end of the longest run of finished chunks, so a crash never skips
 * blocks (finished chunks past a gap are re-read, which is harmless: rows are keyed by tx and log index). Run again
 * later to extend it; this is the index's incremental refresh for holders.
 */
export async function scanLogs(
  db: DatabaseSync,
  rpcs: JsonRpc | readonly JsonRpc[],
  o: { to: number; windowsPerBatch?: number; log?: (line: string) => void },
): Promise<ScanReport> {
  const log = o.log ?? (() => undefined)
  const workers = Array.isArray(rpcs) ? (rpcs as readonly JsonRpc[]) : [rpcs as JsonRpc]
  const chunk = WINDOW * (o.windowsPerBatch ?? 5)
  // Forward only: holders are read by `sync` at circuits.indexed_block, so transfers before the earliest of those add
  // nothing. Skip ahead to it; meta 'logs_from' records where the transfer history in this DB starts.
  const ownersRead = (db.prepare('SELECT MIN(indexed_block) AS b FROM circuits').get() as { b: number | null }).b
  const resume = Number(getMeta(db, 'logs_block') ?? FACTORY_CREATED_BLOCK - 1) + 1
  const from = ownersRead != null && ownersRead > resume ? ownersRead : resume
  if (from !== resume) setMeta(db, 'logs_from', String(from))
  const processors = (db.prepare('SELECT address FROM processors').all() as { address: string }[]).map((r) => r.address)
  const putTransfer = db.prepare('INSERT OR IGNORE INTO transfers VALUES (?, ?, ?, ?, ?, ?, ?)')
  const putFactory = db.prepare('INSERT OR IGNORE INTO factory_logs VALUES (?, ?, ?, ?, ?)')
  let transfers = 0
  let factoryLogs = 0
  let lastLogged = from

  const starts: number[] = []
  for (let s = from; s <= o.to; s += chunk) starts.push(s)
  const done = new Map<number, number>() // chunk start -> chunk end, finished but not yet contiguous
  let frontier = from // first block not yet covered by a contiguous finished run
  let next = 0
  let failure: unknown

  async function work(rpc: JsonRpc): Promise<void> {
    while (failure === undefined && next < starts.length) {
      const start = starts[next++]!
      const ranges: [number, number][] = []
      for (let s = start; s <= Math.min(o.to, start + chunk - 1); s += WINDOW) ranges.push([s, Math.min(o.to, s + WINDOW - 1)])
      const calls: RpcCall[] = ranges.flatMap(([a, b]) => [
        { method: 'eth_getLogs', params: [{ fromBlock: hex(a), toBlock: hex(b), address: processors, topics: [TOPIC_TRANSFER] }] },
        { method: 'eth_getLogs', params: [{ fromBlock: hex(a), toBlock: hex(b), address: PROCESSOR_FACTORY }] },
      ])
      const results = await rpc.batch(calls)
      const failed = results.find((r) => !r.ok)
      if (failed && !failed.ok) {
        failure = failed.error
        return
      }
      done.set(start, ranges[ranges.length - 1]![1])
      transaction(db, () => {
        results.forEach((r, i) => {
          for (const l of (r.ok ? r.result : []) as RawLog[]) {
            const block = Number(BigInt(l.blockNumber))
            const logIndex = Number(BigInt(l.logIndex))
            if (i % 2 === 0) {
              if (l.topics.length < 4) continue // ERC-20 style Transfer from another contract; circuits carry the id as topic 3
              putTransfer.run(l.address.toLowerCase(), Number(BigInt(l.topics[3]!)), topicAddress(l.topics[1]!), topicAddress(l.topics[2]!), block, l.transactionHash, logIndex)
              transfers++
            } else {
              putFactory.run(block, l.transactionHash, logIndex, JSON.stringify(l.topics), l.data)
              factoryLogs++
            }
          }
        })
        while (done.has(frontier)) {
          const end = done.get(frontier)!
          done.delete(frontier)
          frontier = end + 1
        }
        if (frontier > from) setMeta(db, 'logs_block', String(frontier - 1))
      })
      if (frontier - lastLogged >= 100_000) {
        log(`logs to block ${frontier - 1} (${Math.round(((frontier - from) / Math.max(1, o.to - from + 1)) * 100)}%): ${transfers} transfers, ${factoryLogs} factory logs`)
        lastLogged = frontier
      }
    }
  }

  await Promise.all(workers.map((rpc) => work(rpc)))
  if (failure !== undefined) throw failure
  log(`logs to block ${frontier - 1} (done): ${transfers} transfers, ${factoryLogs} factory logs`)
  return { from, to: o.to, transfers, factoryLogs }
}

/**
 * Bring circuits.owner up to the latest transfer seen in the log history, so holders stay current between full syncs.
 * Only transfers after the block the owner was read at (circuits.indexed_block) count, so older log rows never
 * overwrite a fresher holder. Returns how many circuits changed holder.
 */
export function applyHolders(db: DatabaseSync): number {
  const latest = `SELECT t.to_addr FROM transfers t WHERE t.processor = circuits.processor AND t.id = circuits.id
         AND t.block > circuits.indexed_block ORDER BY t.block DESC, t.log_index DESC LIMIT 1`
  const res = db
    .prepare(
      `UPDATE circuits SET owner = (${latest})
       WHERE (${latest}) IS NOT NULL AND lower(owner) IS NOT (${latest})`,
    )
    .run()
  return Number(res.changes)
}

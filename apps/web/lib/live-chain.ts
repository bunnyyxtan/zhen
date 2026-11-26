import 'server-only'
import { decodeNetlist, designCost, linkCircuit } from '@zhen/core'
import { JsonRpc, NotIndexedError, TapeOutReader, checkLive, resolveFactoryProcessor } from '@zhen/indexer'
import type { LiveCheckResult, LiveProcessorFacts, Subject, Verdict } from '@zhen/indexer'
import { indexDb } from './index-db'
import { publicCheck, publicVerdict, verdictOrReason } from './public-verdict'
import type { NetlistMetrics } from './records'
import { parseQuery, parseSubject } from './subject'

const RPC_TIMEOUT_MS = 3000
const HEAD_CACHE_MS = 5000
const LIVE_CACHE_MS = 30_000

const liveRpc = new JsonRpc({
  url: process.env.ZHEN_RPC ?? 'https://rpc.xlayer.tech',
  maxBatch: 10,
  minIntervalMs: 0,
  maxRetries: 1,
  fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(RPC_TIMEOUT_MS) }),
})

let headHit: { at: number; block: number } | undefined
const procIdxCache = new Map<number, { at: number; value: LiveProcessorFacts | undefined }>()
const liveCache = new Map<string, { at: number; value: LiveCheckResult }>()

async function liveReader(): Promise<TapeOutReader> {
  if (!headHit || Date.now() - headHit.at >= HEAD_CACHE_MS) {
    const block = Number(BigInt(await liveRpc.call<string>('eth_blockNumber', [])))
    headHit = { at: Date.now(), block }
  }
  return new TapeOutReader(liveRpc, headHit.block)
}

function subjectKey(s: Subject): string {
  if (s.kind === 'circuit') return `c:${s.processor.toLowerCase()}:${s.id}`
  if (s.kind === 'processor') return `p:${s.address.toLowerCase()}`
  return `n:${s.netlistId.toLowerCase()}`
}

async function resolveProcessorIdxLive(idx: number): Promise<LiveProcessorFacts | undefined> {
  const hit = procIdxCache.get(idx)
  if (hit && Date.now() - hit.at < LIVE_CACHE_MS) return hit.value
  if (procIdxCache.size > 500) procIdxCache.clear()
  const value = await resolveFactoryProcessor(indexDb(), await liveReader(), { idx })
  procIdxCache.set(idx, { at: Date.now(), value })
  return value
}

/** Parse ?name= | ?processor=&id= | ?processor= | ?netlistId= with live ProcessorFactory fallback for new ?name= indices. */
export async function parseSubjectLive(q: URLSearchParams): Promise<Subject | string> {
  const sync = parseSubject(q)
  if (typeof sync !== 'string') return sync
  const name = q.get('name')
  if (name) {
    const m = /^(\d{1,10})\.2\.(\d{1,6})$/.exec(name)
    if (m && sync.startsWith('no processor with index ')) {
      try {
        const proc = await resolveProcessorIdxLive(Number(m[2]))
        if (proc) return { kind: 'circuit', processor: proc.address, id: Number(m[1]) }
      } catch {
        // Fall through to the snapshot error when X Layer RPC is unreachable.
      }
    }
  }
  return sync
}

/** Parse a user search query with live ProcessorFactory fallback for TapeOut dot-names. */
export async function parseQueryLive(raw: string): Promise<Subject | string> {
  const sync = parseQuery(raw)
  if (typeof sync !== 'string') return sync
  const s = raw.trim()
  if (/^\d{1,10}\.2\.\d{1,6}$/.test(s)) return parseSubjectLive(new URLSearchParams({ name: s }))
  return sync
}

/** Unstripped verdict from snapshot first, falling back to live X Layer RPC when newer than the snapshot. */
export async function checkLiveRaw(subject: Subject): Promise<LiveCheckResult> {
  const key = subjectKey(subject)
  const hit = liveCache.get(key)
  if (hit && Date.now() - hit.at < LIVE_CACHE_MS) return hit.value
  if (liveCache.size > 500) liveCache.clear()
  const res = await checkLive(indexDb(), await liveReader(), subject)
  if (res.live) liveCache.set(key, { at: Date.now(), value: res })
  return res
}

/** Public verdict from snapshot first, falling back to live X Layer RPC when newer than the snapshot. */
export async function publicCheckLive(subject: Subject): Promise<LiveCheckResult> {
  try {
    return { verdict: publicCheck(subject), live: false }
  } catch (e) {
    if (!(e instanceof NotIndexedError)) throw e
  }
  const res = await checkLiveRaw(subject)
  return { ...res, verdict: publicVerdict(res.verdict) }
}

/** Public verdict with live X Layer fallback, or a status message when not on-chain yet or RPC timed out. */
export async function verdictOrReasonLive(
  subject: Subject,
): Promise<{ verdict: Verdict | string; live: boolean; processor?: LiveCheckResult['processor']; circuit?: LiveCheckResult['circuit'] }> {
  try {
    return await publicCheckLive(subject)
  } catch (e) {
    if (e instanceof NotIndexedError) return { verdict: verdictOrReason(subject), live: false }
    // RPC timeout or network error on unindexed subject: degrade cleanly to the snapshot notice.
    return { verdict: verdictOrReason(subject), live: false }
  }
}

/** Decode live netlist bytes into gate breakdown, depth and PoD cost without touching SQLite. */
export function bytesMetrics(bytes: Uint8Array, nIn: number, nOut: number, hasRef: boolean): NetlistMetrics | undefined {
  try {
    const raw = decodeNetlist(bytes, nIn)
    let nand = 0
    let latch = 0
    let refs = 0
    for (const e of raw) {
      if (e.op === 'nand') nand += 1
      else if (e.op === 'latch') latch += 1
      else refs += 1
    }
    if (hasRef || refs > 0) return { nIn, nOut, nand, latch, refs, depth: null, cost: null }
    const dc = designCost(linkCircuit(bytes, nIn, nOut))
    return { nIn, nOut, nand, latch, refs, depth: dc?.depth ?? null, cost: dc?.cost ?? null }
  } catch {
    return undefined
  }
}

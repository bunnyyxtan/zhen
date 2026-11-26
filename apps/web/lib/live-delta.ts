import 'server-only'
import { netlistId } from '@zhen/core'
import { JsonRpc, POD_PROCESSOR, TapeOutReader } from '@zhen/indexer'
import { indexDb } from './index-db'

export interface LiveProcessorDelta {
  readonly idx: number
  readonly address: string
  readonly name: string | null
}

export interface LiveCircuitDelta {
  readonly processor: string
  readonly id: number
  readonly netlistId: string
  readonly owner: string | null
}

export interface LiveDelta {
  readonly reachable: boolean
  readonly headBlock: number | null
  readonly snapshotBlock: number
  readonly blockLag: number | null
  readonly snapshotProcessors: number
  readonly liveProcessors: number | null
  readonly newProcessorsCount: number
  readonly newProcessors: readonly LiveProcessorDelta[]
  readonly snapshotPodNextId: number
  readonly livePodNextId: number | null
  readonly newPodCircuitsCount: number
  readonly newPodCircuits: readonly LiveCircuitDelta[]
  readonly cachedAt: number
}

const DELTA_TTL_MS = 60_000
const deltaRpc = new JsonRpc({
  url: process.env.ZHEN_RPC ?? 'https://rpc.xlayer.tech',
  maxBatch: 10,
  minIntervalMs: 0,
  maxRetries: 0,
  fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(2500) }),
})

let deltaCache: LiveDelta | undefined

/**
 * Reads X Layer head, ProcessorFactory count, and FAB-Genisis nextId at most once every 60 seconds, computing
 * post-snapshot processors and circuits without mutating the read-only SQLite snapshot.
 */
export async function getLiveDelta(): Promise<LiveDelta> {
  if (deltaCache && Date.now() - deltaCache.cachedAt < DELTA_TTL_MS) return deltaCache
  const db = indexDb()
  const snapshotBlock = Number((db.prepare("SELECT value FROM meta WHERE key = 'last_sync_block'").get() as { value: string } | undefined)?.value ?? 0)
  const snapshotProcessors = Number((db.prepare('SELECT COUNT(*) AS n FROM processors').get() as { n: number }).n)
  const podRow = db.prepare('SELECT next_id FROM processors WHERE address = ?').get(POD_PROCESSOR) as { next_id: number } | undefined
  const snapshotPodNextId = Number(podRow?.next_id ?? 1)

  try {
    const headBlock = Number(BigInt(await deltaRpc.call<string>('eth_blockNumber', [])))
    const reader = new TapeOutReader(deltaRpc, headBlock)
    const [liveProcessors, [podNextRaw]] = await Promise.all([reader.processorCount(), reader.nextIds([POD_PROCESSOR])])
    const livePodNextId = podNextRaw ?? snapshotPodNextId

    const newProcessorsCount = Math.max(0, liveProcessors - snapshotProcessors)
    const newProcessors: LiveProcessorDelta[] = []
    if (newProcessorsCount > 0) {
      const cap = Math.min(20, newProcessorsCount)
      const idxs = Array.from({ length: cap }, (_, i) => snapshotProcessors + i)
      const addrs = (await reader.processorsAt(idxs)).map((a) => a.toLowerCase())
      const names = await reader.names(addrs)
      for (let i = 0; i < idxs.length; i++) {
        const address = addrs[i]
        if (address) newProcessors.push({ idx: idxs[i]!, address, name: names[i] ?? null })
      }
    }

    const newPodCircuitsCount = Math.max(0, livePodNextId - snapshotPodNextId)
    const newPodCircuits: LiveCircuitDelta[] = []
    if (newPodCircuitsCount > 0) {
      const cap = Math.min(25, newPodCircuitsCount)
      const ids = Array.from({ length: cap }, (_, i) => snapshotPodNextId + i)
      const reads = await reader.circuits(POD_PROCESSOR, ids)
      for (let i = 0; i < ids.length; i++) {
        const c = reads[i]
        if (c && !('missing' in c)) {
          newPodCircuits.push({
            processor: POD_PROCESSOR,
            id: ids[i]!,
            netlistId: netlistId(c.netlist, c.nIn, c.nOut),
            owner: c.owner,
          })
        }
      }
    }

    deltaCache = {
      reachable: true,
      headBlock,
      snapshotBlock,
      blockLag: Math.max(0, headBlock - snapshotBlock),
      snapshotProcessors,
      liveProcessors,
      newProcessorsCount,
      newProcessors,
      snapshotPodNextId,
      livePodNextId,
      newPodCircuitsCount,
      newPodCircuits,
      cachedAt: Date.now(),
    }
    return deltaCache
  } catch {
    return (
      deltaCache ?? {
        reachable: false,
        headBlock: null,
        snapshotBlock,
        blockLag: null,
        snapshotProcessors,
        liveProcessors: null,
        newProcessorsCount: 0,
        newProcessors: [],
        snapshotPodNextId,
        livePodNextId: null,
        newPodCircuitsCount: 0,
        newPodCircuits: [],
        cachedAt: Date.now(),
      }
    )
  }
}

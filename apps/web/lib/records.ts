import 'server-only'
import { decodeNetlist, designCost, linkCircuit } from '@zhen/core'
import { check } from '@zhen/indexer'
import type { Verdict } from '@zhen/indexer'
import { cachedQuery, indexDb } from './index-db'
import { HIDDEN_CODES, isVerdictBadgeable, publicVerdict } from './public-verdict'

export interface NetlistMetrics {
  readonly nIn: number
  readonly nOut: number
  readonly nand: number
  readonly latch: number
  readonly refs: number
  readonly depth: number | null
  readonly cost: number | null
}

/** Decode stored TAP-02 bytes from the snapshot to show gate breakdown, depth and PoD cost (zero RPC). */
export function netlistMetrics(netlistId: string): NetlistMetrics | undefined {
  const row = indexDb()
    .prepare('SELECT bytes, n_in AS nIn, n_out AS nOut, has_ref AS hasRef FROM netlists WHERE netlist_id = ?')
    .get(netlistId) as { bytes: Uint8Array; nIn: number; nOut: number; hasRef: number } | undefined
  if (!row) return undefined
  try {
    const raw = decodeNetlist(row.bytes, row.nIn)
    let nand = 0
    let latch = 0
    let refs = 0
    for (const e of raw) {
      if (e.op === 'nand') nand += 1
      else if (e.op === 'latch') latch += 1
      else refs += 1
    }
    if (row.hasRef || refs > 0) return { nIn: row.nIn, nOut: row.nOut, nand, latch, refs, depth: null, cost: null }
    const dc = designCost(linkCircuit(row.bytes, row.nIn, row.nOut))
    return { nIn: row.nIn, nOut: row.nOut, nand, latch, refs, depth: dc?.depth ?? null, cost: dc?.cost ?? null }
  } catch {
    return undefined
  }
}

export interface ProcessorInfo {
  readonly address: string
  readonly idx: number
  readonly name: string | null
  readonly creator: string | null
  readonly createdBlock: number | null
  readonly circuits: number
}

export interface CircuitInfo {
  readonly netlistId: string | null
  readonly owner: string | null
  readonly gateCount: number | null
  readonly missing: string | null
}

export interface CircuitRow {
  readonly processor: string
  readonly processorName: string | null
  readonly idx: number
  readonly id: number
  readonly owner: string | null
  /** Other circuits in the index with the same netlist bytes. */
  readonly shared: number
}

export interface NetlistInfo {
  readonly nIn: number
  readonly nOut: number
  readonly fpKind: string | null
  readonly circuits: number
}

export const PAGE_SIZE = 50

/** Block that circuit holders are current to: the transfer scan's end when it has run, else the last sync. */
export function holdersAsOf(): number | undefined {
  const row = indexDb()
    .prepare("SELECT value FROM meta WHERE key IN ('logs_block', 'last_sync_block') ORDER BY CAST(value AS INTEGER) DESC LIMIT 1")
    .get() as { value: string } | undefined
  return row ? Number(row.value) : undefined
}

export function processorInfo(address: string): ProcessorInfo | undefined {
  return indexDb()
    .prepare(
      `SELECT address, idx, name, creator, created_block AS createdBlock,
              (SELECT COUNT(*) FROM circuits c WHERE c.processor = p.address AND c.missing IS NULL) AS circuits
       FROM processors p WHERE address = ?`,
    )
    .get(address) as ProcessorInfo | undefined
}

export function circuitInfo(processor: string, id: number): CircuitInfo | undefined {
  return indexDb()
    .prepare('SELECT netlist_id AS netlistId, owner, gate_count AS gateCount, missing FROM circuits WHERE processor = ? AND id = ?')
    .get(processor, id) as CircuitInfo | undefined
}

const ROW = `SELECT c.processor, p.name AS processorName, p.idx, c.id, c.owner,
  (SELECT COUNT(*) FROM circuits o WHERE o.netlist_id = c.netlist_id) - 1 AS shared
  FROM circuits c JOIN processors p ON p.address = c.processor`

/** One page of a processor's circuits, by id. */
export function processorCircuits(address: string, page: number): CircuitRow[] {
  return indexDb()
    .prepare(`${ROW} WHERE c.processor = ? AND c.missing IS NULL ORDER BY c.id LIMIT ? OFFSET ?`)
    .all(address, PAGE_SIZE, (page - 1) * PAGE_SIZE) as unknown as CircuitRow[]
}

export function netlistInfo(netlistId: string): NetlistInfo | undefined {
  return indexDb()
    .prepare(
      `SELECT n_in AS nIn, n_out AS nOut, fp_kind AS fpKind,
              (SELECT COUNT(*) FROM circuits c WHERE c.netlist_id = n.netlist_id) AS circuits
       FROM netlists n WHERE netlist_id = ?`,
    )
    .get(netlistId) as NetlistInfo | undefined
}

/** One page of the circuits that carry a netlist, in processor and id order. */
export function netlistCircuits(netlistId: string, page: number): CircuitRow[] {
  return indexDb()
    .prepare(`${ROW} WHERE c.netlist_id = ? ORDER BY p.idx, c.id LIMIT ? OFFSET ?`)
    .all(netlistId, PAGE_SIZE, (page - 1) * PAGE_SIZE) as unknown as CircuitRow[]
}

export interface AddressSummary {
  readonly circuits: number
  readonly processors: number
  readonly deployed: number
}

/** What an address holds and has deployed, from the snapshot. Addresses are stored lowercase. */
export function addressSummary(address: string): AddressSummary {
  const db = indexDb()
  const held = db.prepare('SELECT COUNT(*) AS circuits, COUNT(DISTINCT processor) AS processors FROM circuits WHERE owner = ?').get(address) as {
    circuits: number
    processors: number
  }
  const deployed = (db.prepare('SELECT COUNT(*) AS n FROM processors WHERE creator = ?').get(address) as { n: number }).n
  return { ...held, deployed }
}

/** One page of the circuits an address holds, by processor and id. */
export function heldCircuits(address: string, page: number): CircuitRow[] {
  return indexDb()
    .prepare(`${ROW} WHERE c.owner = ? AND c.missing IS NULL ORDER BY p.idx, c.id LIMIT ? OFFSET ?`)
    .all(address, PAGE_SIZE, (page - 1) * PAGE_SIZE) as unknown as CircuitRow[]
}

export interface EnrichedCircuitRow extends CircuitRow {
  readonly level: Verdict['level']
  readonly canBadge: boolean
}

/**
 * A few indexed circuits whose verdict lets their holder record a badge, for the badges page (last-inserted first).
 * ponytail: scans 300 circuits once per server instance; widen the scan if fewer than `limit` qualify.
 */
export const badgeableExamples = cachedQuery((limit: number): CircuitRow[] => {
  const db = indexDb()
  const candidates = db
    .prepare(`${ROW} WHERE c.missing IS NULL AND c.netlist_id IS NOT NULL ORDER BY c.rowid DESC LIMIT 300`)
    .all() as unknown as CircuitRow[]
  const out: CircuitRow[] = []
  for (const r of candidates) {
    if (out.length >= limit) break
    try {
      if (isVerdictBadgeable(check(db, { kind: 'circuit', processor: r.processor, id: r.id }))) out.push(r)
    } catch {
      // A circuit the engine cannot check is simply not listed.
    }
  }
  return out
})

/** Held circuits enriched with their public verdict level and badge eligibility. */
// The snapshot only changes when the app is redeployed, so a circuit's level and badge eligibility are worked out once
// per process. A wallet with fifty circuits then costs the checks only on its first view.
const circuitLevels = new Map<string, { level: Verdict['level']; canBadge: boolean }>()

export function heldCircuitsEnriched(address: string, page: number): EnrichedCircuitRow[] {
  const db = indexDb()
  return heldCircuits(address, page).map((r) => {
    try {
      const key = `${r.processor}:${r.id}`
      let hit = circuitLevels.get(key)
      if (!hit) {
        const full = check(db, { kind: 'circuit', processor: r.processor, id: r.id })
        hit = { level: publicVerdict(full).level, canBadge: isVerdictBadgeable(full) }
        if (circuitLevels.size > 20_000) circuitLevels.clear()
        circuitLevels.set(key, hit)
      }
      return { ...r, level: hit.level, canBadge: hit.canBadge }
    } catch {
      return { ...r, level: 'caution', canBadge: false }
    }
  })
}

export interface EnrichedDeployedRow {
  readonly address: string
  readonly idx: number
  readonly name: string | null
  readonly circuits: number
  readonly level: Verdict['level']
  readonly canBadge: boolean
}

/** Processors an address deployed, enriched with verdict level and badge eligibility. */
export function deployedProcessorsEnriched(address: string): EnrichedDeployedRow[] {
  const db = indexDb()
  return deployedProcessors(address).map((p) => {
    try {
      const full = check(db, { kind: 'processor', address: p.address })
      const pub = publicVerdict(full)
      const canBadge = isVerdictBadgeable(full)
      return { ...p, level: pub.level, canBadge }
    } catch {
      return { ...p, level: 'caution', canBadge: false }
    }
  })
}

/** Processors an address deployed. */
export function deployedProcessors(address: string): { address: string; idx: number; name: string | null; circuits: number }[] {
  return indexDb()
    .prepare('SELECT address, idx, name, next_id - 1 AS circuits FROM processors WHERE creator = ? ORDER BY idx')
    .all(address) as unknown as { address: string; idx: number; name: string | null; circuits: number }[]
}

/** ?page= as a positive integer, 1 when absent or invalid. */
export function pageParam(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw)
  return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : 1
}

/** Non-degenerate FabX PoD task a circuit was mined for, if any. */
export function circuitPodTask(processor: string, id: number): { id: number; code: string } | undefined {
  const row = indexDb()
    .prepare(
      `SELECT t.id, t.name FROM pod_circuits pc JOIN pod_tasks t ON t.id = pc.task_id
       WHERE pc.processor = ? AND pc.circuit_id = ? AND t.degenerate = 0`,
    )
    .get(processor, id) as { id: number; name: string | null } | undefined
  if (!row) return undefined
  return { id: row.id, code: row.name?.split(' ')[0] ?? `Task ${row.id}` }
}

/** First circuit id carrying the same netlist on this processor, when earlier than `id`. */
export function earlierCopyId(processor: string, id: number, netlistId: string): number | undefined {
  const row = indexDb()
    .prepare('SELECT MIN(id) AS firstId FROM circuits WHERE processor = ? AND netlist_id = ? AND id < ?')
    .get(processor, netlistId, id) as { firstId: number | null } | undefined
  return row?.firstId ?? undefined
}

/** Circuits with different netlist bytes that share the same behaviour fingerprint. */
export function twinCircuits(netlistId: string, fpHash?: string | null, limit = 50): CircuitRow[] {
  const db = indexDb()
  const fp =
    fpHash ??
    (db.prepare('SELECT fp_hash FROM netlists WHERE netlist_id = ?').get(netlistId) as { fp_hash: string | null } | undefined)?.fp_hash ??
    null
  if (!fp) return []
  return db
    .prepare(
      `${ROW} JOIN netlists n ON n.netlist_id = c.netlist_id
       WHERE n.fp_hash = ? AND n.netlist_id <> ? AND c.missing IS NULL ORDER BY p.idx, c.id LIMIT ?`,
    )
    .all(fp, netlistId, limit) as unknown as CircuitRow[]
}

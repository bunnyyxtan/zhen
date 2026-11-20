import 'server-only'
import { indexDb } from './index-db'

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

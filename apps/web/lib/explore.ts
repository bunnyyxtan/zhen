import 'server-only'
import { cachedQuery, indexDb } from './index-db'

export interface NetlistGroup {
  readonly netlistId: string
  readonly circuits: number
  readonly processors: number
  readonly holders: number
}

export interface NameGroup {
  readonly name: string
  readonly processors: number
  readonly deployers: number
}

export interface ProcessorRow {
  readonly address: string
  readonly idx: number
  readonly name: string | null
  readonly circuits: number
  readonly creator: string | null
  readonly createdBlock: number | null
  /** Circuits on it whose netlist another circuit also carries. */
  readonly shared: number
  /** Other processors in the index with the same normalized name. */
  readonly namesakes: number
}

/** A processor in the heat field: its circuits and how many of them share a netlist with another circuit. */
export interface HeatCell {
  readonly address: string
  readonly idx: number
  readonly name: string | null
  readonly circuits: number
  readonly shared: number
}

/**
 * Heat step for a processor, the app's unit: 0 no circuits, then 1 to 5 by the share of its circuits whose netlist
 * other circuits also carry (none, under a quarter, under half, under four fifths, the rest).
 */
export function heatStep(circuits: number, shared: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (circuits === 0) return 0
  const r = shared / circuits
  return r === 0 ? 1 : r < 0.25 ? 2 : r < 0.5 ? 3 : r < 0.8 ? 4 : 5
}

/** Every processor with its shared-netlist count, largest first. */
export const heatField = cachedQuery((): HeatCell[] =>
  indexDb()
    .prepare(
      `WITH nl AS (SELECT netlist_id, COUNT(*) AS n FROM circuits WHERE netlist_id IS NOT NULL AND missing IS NULL GROUP BY netlist_id)
       SELECT p.address, p.idx, p.name, COUNT(c.id) AS circuits, COALESCE(SUM(nl.n > 1), 0) AS shared
       FROM processors p
       LEFT JOIN circuits c ON c.processor = p.address AND c.missing IS NULL
       LEFT JOIN nl ON nl.netlist_id = c.netlist_id
       GROUP BY p.address ORDER BY circuits DESC, p.idx`,
    )
    .all() as unknown as HeatCell[],
)

export type ProcessorSort ='circuits' | 'newest' | 'oldest' | 'name'
export const PROCESSOR_SORTS: readonly ProcessorSort[] = ['circuits', 'newest', 'oldest', 'name']

/** Netlists carried by the most circuits. */
export const topNetlists = cachedQuery((limit: number): NetlistGroup[] =>
  indexDb()
    .prepare(
      `SELECT netlist_id AS netlistId, COUNT(*) AS circuits, COUNT(DISTINCT processor) AS processors,
              COUNT(DISTINCT lower(owner)) AS holders
       FROM circuits WHERE netlist_id IS NOT NULL AND missing IS NULL
       GROUP BY netlist_id HAVING circuits > 1 ORDER BY circuits DESC LIMIT ?`,
    )
    .all(limit) as unknown as NetlistGroup[],
)

/** Processor names used by more than one processor. */
export const nameGroups = cachedQuery((limit: number): NameGroup[] =>
  indexDb()
    .prepare(
      `SELECT MIN(name) AS name, COUNT(*) AS processors, COUNT(DISTINCT creator) AS deployers
       FROM processors WHERE name_norm IS NOT NULL AND name_norm <> ''
       GROUP BY name_norm HAVING processors > 1 ORDER BY processors DESC, name LIMIT ?`,
    )
    .all(limit) as unknown as NameGroup[],
)

const ROW = `SELECT p.address, p.idx, p.name, p.next_id - 1 AS circuits, p.creator, p.created_block AS createdBlock,
  (SELECT COUNT(*) FROM circuits c WHERE c.processor = p.address AND c.missing IS NULL
     AND EXISTS (SELECT 1 FROM circuits o WHERE o.netlist_id = c.netlist_id AND (o.processor <> c.processor OR o.id <> c.id))) AS shared,
  CASE WHEN p.name_norm IS NULL OR p.name_norm = '' THEN 0
       ELSE (SELECT COUNT(*) FROM processors o WHERE o.name_norm = p.name_norm) - 1 END AS namesakes
  FROM processors p`

const ORDER: Record<ProcessorSort, string> = {
  circuits: 'circuits DESC, p.idx',
  newest: 'p.idx DESC',
  oldest: 'p.idx',
  name: "lower(COALESCE(NULLIF(p.name, ''), '~')), p.idx",
}

function where(q: string): { sql: string; args: string[] } {
  const s = q.trim().toLowerCase()
  if (!s) return { sql: '', args: [] }
  if (/^0x[0-9a-f]{1,40}$/.test(s)) return { sql: 'WHERE p.address LIKE ?', args: [`${s}%`] }
  return { sql: "WHERE lower(p.name) LIKE ? ESCAPE '\\'", args: [`%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`] }
}

/** One page of the processor directory, filtered by name or address prefix. */
export function processorList(q: string, sort: ProcessorSort, page: number, size: number): { rows: ProcessorRow[]; total: number } {
  const w = where(q)
  const db = indexDb()
  const total = Number((db.prepare(`SELECT COUNT(*) AS n FROM processors p ${w.sql}`).get(...w.args) as { n: number }).n)
  const rows = db.prepare(`${ROW} ${w.sql} ORDER BY ${ORDER[sort]} LIMIT ? OFFSET ?`).all(...w.args, size, (page - 1) * size) as unknown as ProcessorRow[]
  return { rows, total }
}

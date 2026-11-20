import 'server-only'
import { indexDb } from './index-db'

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
  /** Other processors in the index with the same normalized name. */
  readonly namesakes: number
}

export type ProcessorSort = 'circuits' | 'newest' | 'oldest' | 'name'
export const PROCESSOR_SORTS: readonly ProcessorSort[] = ['circuits', 'newest', 'oldest', 'name']

/** Netlists carried by the most circuits. */
export function topNetlists(limit: number): NetlistGroup[] {
  return indexDb()
    .prepare(
      `SELECT netlist_id AS netlistId, COUNT(*) AS circuits, COUNT(DISTINCT processor) AS processors,
              COUNT(DISTINCT lower(owner)) AS holders
       FROM circuits WHERE netlist_id IS NOT NULL AND missing IS NULL
       GROUP BY netlist_id HAVING circuits > 1 ORDER BY circuits DESC LIMIT ?`,
    )
    .all(limit) as unknown as NetlistGroup[]
}

/** Processor names used by more than one processor. */
export function nameGroups(limit: number): NameGroup[] {
  return indexDb()
    .prepare(
      `SELECT MIN(name) AS name, COUNT(*) AS processors, COUNT(DISTINCT creator) AS deployers
       FROM processors WHERE name_norm IS NOT NULL AND name_norm <> ''
       GROUP BY name_norm HAVING processors > 1 ORDER BY processors DESC, name LIMIT ?`,
    )
    .all(limit) as unknown as NameGroup[]
}

const ROW = `SELECT p.address, p.idx, p.name, p.next_id - 1 AS circuits, p.creator, p.created_block AS createdBlock,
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

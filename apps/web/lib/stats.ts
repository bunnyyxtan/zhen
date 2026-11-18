import 'server-only'
import { getMeta, KNOWN_PROCESSORS } from '@zhen/indexer'
import { indexDb } from './index-db'

export interface IndexStats {
  block: number
  processors: number
  circuits: number
  uniqueNetlists: number
  copiedCircuits: number
  /** Circuits that repeat a netlist an earlier circuit already carries (each group's first circuit excluded). */
  copies: number
  twinGroups: number
  podDesigns: number
  podFailing: number
  nameGroups: number
  podLookalikes: number
}

/** Headline numbers for the site, read from the snapshot (cached per process; the snapshot is immutable). */
let cached: IndexStats | undefined

export function indexStats(): IndexStats {
  if (cached) return cached
  const db = indexDb()
  const one = (sql: string, ...args: (string | number)[]): number => Number(Object.values(db.prepare(sql).get(...args) as object)[0] ?? 0)
  const pod = Object.keys(KNOWN_PROCESSORS)[0]!
  cached = {
    block: Number(getMeta(db, 'last_sync_block') ?? 0),
    processors: one('SELECT COUNT(*) FROM processors'),
    circuits: one('SELECT COUNT(*) FROM circuits WHERE missing IS NULL'),
    uniqueNetlists: one('SELECT COUNT(*) FROM netlists'),
    copies: one('SELECT COALESCE(SUM(n - 1), 0) FROM (SELECT COUNT(*) AS n FROM circuits WHERE netlist_id IS NOT NULL AND missing IS NULL GROUP BY netlist_id)'),
    copiedCircuits: one('SELECT COALESCE(SUM(n), 0) FROM (SELECT COUNT(*) AS n FROM circuits WHERE netlist_id IS NOT NULL GROUP BY netlist_id HAVING n > 1)'),
    twinGroups: one('SELECT COUNT(*) FROM (SELECT fp_hash FROM netlists WHERE fp_hash IS NOT NULL GROUP BY fp_hash HAVING COUNT(*) > 1)'),
    podDesigns: one('SELECT COUNT(*) FROM pod_designs'),
    podFailing: one('SELECT COUNT(*) FROM pod_designs WHERE passes = 0'),
    nameGroups: one("SELECT COUNT(*) FROM (SELECT name_norm FROM processors WHERE name_norm IS NOT NULL AND name_norm <> '' GROUP BY name_norm HAVING COUNT(*) > 1)"),
    podLookalikes: one(
      `SELECT COUNT(*) FROM processors p, processors o WHERE o.address = ? AND p.name_norm = o.name_norm
       AND p.address <> o.address AND p.creator IS NOT NULL AND p.creator <> o.creator`,
      pod,
    ),
  }
  return cached
}

export const fmt = (n: number): string => n.toLocaleString('en-US')

import 'server-only'
import { COMMON_TEMPLATE_MIN_WALLETS, getMeta, KNOWN_PROCESSORS } from '@zhen/indexer'
import { indexDb } from './index-db'

/** Circuits whose provenance verdict is `code`, from the count stored with the Merkle tree; undefined on older snapshots. */
function verdictCount(db: ReturnType<typeof indexDb>, code: string): number | undefined {
  try {
    const raw = getMeta(db, 'merkle_provenance')
    if (!raw) return undefined
    const n = (JSON.parse(raw) as Record<string, number>)[code]
    return typeof n === 'number' ? n : 0
  } catch {
    return undefined
  }
}

export interface IndexStats {
  block: number
  processors: number
  circuits: number
  uniqueNetlists: number
  copiedCircuits: number
  /** Circuits that repeat a netlist an earlier circuit already carries (each group's first circuit excluded). */
  copies: number
  referenceNetlists: number
  referenceCircuits: number
  referenceRepeats: number
  templateNetlists: number
  templateCircuits: number
  templateRepeats: number
  duplicates: number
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
  const copies = one('SELECT COALESCE(SUM(n - 1), 0) FROM (SELECT COUNT(*) AS n FROM circuits WHERE netlist_id IS NOT NULL AND missing IS NULL GROUP BY netlist_id)')
  const ref = db
    .prepare(
      `SELECT COUNT(*) AS netlists, COALESCE(SUM(n), 0) AS circuits, COALESCE(SUM(n - 1), 0) AS repeats
       FROM (
         SELECT c.netlist_id, COUNT(*) AS n
         FROM circuits c
         WHERE c.netlist_id IS NOT NULL AND c.missing IS NULL
           AND EXISTS (
             SELECT 1 FROM pod_designs d JOIN pod_tasks t ON t.id = d.task_id
             WHERE d.netlist_id = c.netlist_id AND d.passes = 1 AND t.cref IS NOT NULL AND d.cost = t.cref
           )
         GROUP BY c.netlist_id
       )`,
    )
    .get() as { netlists: number; circuits: number; repeats: number }
  const tpl = db
    .prepare(
      `SELECT COUNT(*) AS netlists, COALESCE(SUM(n), 0) AS circuits, COALESCE(SUM(n - 1), 0) AS repeats
       FROM (
         SELECT c.netlist_id, COUNT(*) AS n, COUNT(DISTINCT c.owner) AS w, COUNT(DISTINCT c.processor) AS p,
                SUM(CASE WHEN pc.circuit_id IS NOT NULL THEN 1 ELSE 0 END) AS pod
         FROM circuits c
         LEFT JOIN pod_circuits pc ON pc.processor = c.processor AND pc.circuit_id = c.id
         WHERE c.netlist_id IS NOT NULL AND c.missing IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM pod_designs d JOIN pod_tasks t ON t.id = d.task_id
             WHERE d.netlist_id = c.netlist_id AND d.passes = 1 AND t.cref IS NOT NULL AND d.cost = t.cref
           )
         GROUP BY c.netlist_id
         HAVING w >= ? AND (p >= 2 OR pod = 0)
       )`,
    )
    .get(COMMON_TEMPLATE_MIN_WALLETS) as { netlists: number; circuits: number; repeats: number }
  const referenceRepeats = Number(ref.repeats)
  const templateRepeats = Number(tpl.repeats)
  cached = {
    block: Number(getMeta(db, 'last_sync_block') ?? 0),
    processors: one('SELECT COUNT(*) FROM processors'),
    circuits: one('SELECT COUNT(*) FROM circuits WHERE missing IS NULL'),
    uniqueNetlists: one('SELECT COUNT(*) FROM netlists'),
    copies,
    referenceNetlists: Number(ref.netlists),
    referenceCircuits: Number(ref.circuits),
    referenceRepeats,
    templateNetlists: Number(tpl.netlists),
    templateCircuits: Number(tpl.circuits),
    templateRepeats,
    // Counted from the public verdicts when the snapshot has them, so the landing page matches what each page says.
    duplicates: verdictCount(db, 'DUPLICATE') ?? Math.max(0, copies - referenceRepeats - templateRepeats),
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

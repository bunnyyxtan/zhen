import 'server-only'
import { podDesigns, taskRow } from '@zhen/indexer'
import { cachedQuery, indexDb } from './index-db'

/** A FabX PoD task as listed in the app. Tasks whose vectors cannot rank designs are left out entirely. */
export interface PodTaskRow {
  readonly id: number
  readonly code: string
  readonly title: string
  readonly kind: string
  readonly nIn: number
  readonly nOut: number
  readonly cycles: number
  readonly designs: number
  readonly passing: number
  readonly bestCost: number | null
  readonly circuits: number
}

export type DesignStatus = 'leading' | 'tie-later' | 'ranked' | 'ref' | 'fails'

export interface BoardRow {
  readonly netlistId: string
  readonly rank: number | null
  readonly cost: number | null
  readonly status: DesignStatus
  readonly firstId: number
  readonly firstStart: number
  readonly circuits: number
  readonly failedVector: number | null
}

/** FabX names read "GC-048 <title>": the code, then the title. */
function split(name: string | null, id: number): { code: string; title: string } {
  const [code, ...rest] = (name ?? `Task ${id}`).split(' ')
  return { code: code ?? `Task ${id}`, title: rest.join(' ') }
}

export const podTasks = cachedQuery((): PodTaskRow[] => {
  const rows = indexDb()
    .prepare(
      `SELECT t.id, t.name, t.kind, t.n_in AS nIn, t.n_out AS nOut, t.cycles,
              (SELECT COUNT(*) FROM pod_designs d WHERE d.task_id = t.id) AS designs,
              (SELECT COUNT(*) FROM pod_designs d WHERE d.task_id = t.id AND d.passes = 1 AND d.cost IS NOT NULL) AS passing,
              (SELECT MIN(d.cost) FROM pod_designs d WHERE d.task_id = t.id AND d.passes = 1) AS bestCost,
              (SELECT COUNT(*) FROM pod_circuits pc WHERE pc.task_id = t.id) AS circuits
       FROM pod_tasks t WHERE t.degenerate = 0 ORDER BY t.id`,
    )
    .all() as unknown as (Omit<PodTaskRow, 'code' | 'title'> & { name: string | null })[]
  return rows.map(({ name, ...r }) => ({ ...r, ...split(name, r.id) }))
})

/** Costs of the designs that pass each task's vectors, cheapest first, keyed by task id. */
export const podCostSpreads = cachedQuery((): Map<number, number[]> => {
  const rows = indexDb()
    .prepare('SELECT task_id AS t, cost FROM pod_designs WHERE passes = 1 AND cost IS NOT NULL ORDER BY task_id, cost')
    .all() as { t: number; cost: number }[]
  const out = new Map<number, number[]>()
  for (const r of rows) out.set(r.t, [...(out.get(r.t) ?? []), r.cost])
  return out
})

/** One task's designs, ranked as the verdict engine ranks them; undefined for unknown or unrankable tasks. */
export function podBoard(taskId: number): { task: PodTaskRow; rows: BoardRow[] } | undefined {
  if (taskRow(indexDb(), taskId).degenerate) return undefined
  const task = podTasks().find((t) => t.id === taskId)
  if (!task) return undefined
  const counts = new Map(
    (
      indexDb()
        .prepare(
          `SELECT c.netlist_id AS n, COUNT(*) AS k FROM pod_circuits pc
           JOIN circuits c ON c.processor = pc.processor AND c.id = pc.circuit_id
           WHERE pc.task_id = ? GROUP BY c.netlist_id`,
        )
        .all(taskId) as { n: string; k: number }[]
    ).map((r) => [r.n, r.k]),
  )
  const designs = podDesigns(indexDb(), taskId)
  const ranked = designs.filter((d) => d.passes && d.cost !== null).sort((a, b) => a.cost! - b.cost! || a.firstStart - b.firstStart)
  const best = ranked[0]?.cost ?? null
  const rows: BoardRow[] = ranked.map((d, i) => {
    const rank = new Set(ranked.map((x) => x.cost).filter((c) => c! < d.cost!)).size + 1
    const status: DesignStatus = d.cost === best ? (i === 0 ? 'leading' : 'tie-later') : 'ranked'
    return { netlistId: d.netlistId, rank, cost: d.cost, status, firstId: d.firstId, firstStart: d.firstStart, circuits: counts.get(d.netlistId) ?? 0, failedVector: null }
  })
  const rest: BoardRow[] = designs
    .filter((d) => !(d.passes && d.cost !== null))
    .sort((a, b) => a.firstStart - b.firstStart)
    .map((d) => ({
      netlistId: d.netlistId,
      rank: null,
      cost: d.cost,
      status: d.passes ? 'ref' : 'fails',
      firstId: d.firstId,
      firstStart: d.firstStart,
      circuits: counts.get(d.netlistId) ?? 0,
      failedVector: d.failedVector,
    }))
  return { task, rows: [...rows, ...rest] }
}

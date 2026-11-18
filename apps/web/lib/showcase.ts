import 'server-only'
import { check, KNOWN_PROCESSORS } from '@zhen/indexer'
import type { Verdict } from '@zhen/indexer'
import { indexDb } from './index-db'

/** GC-098 disclosure is pending with FabX; this finding stays out of every public view until then. */
export const HIDDEN_CODES: ReadonlySet<string> = new Set(['POD_WEAK_VECTORS'])

export const POD = Object.keys(KNOWN_PROCESSORS)[0]!

export interface Case {
  readonly query: string
  readonly name: string
  readonly kind: string
  readonly verdict: Verdict
}

/** Real cases from the index, one per kind of result, shown in the case browser. */
const CASES: readonly { query: string; kind: string }[] = [
  { query: '1961.2.323', kind: 'Circuit' },
  { query: '0x00586a4c37039acbfc6ac135cadd49367abf390a', kind: 'Processor' },
  { query: '4895.2.323', kind: 'Circuit' },
  { query: '1946.2.323', kind: 'Circuit' },
  { query: '912.2.323', kind: 'Circuit' },
  { query: '58.2.80', kind: 'Circuit' },
  { query: '4.2.123', kind: 'Circuit' },
  { query: '422.2.323', kind: 'Circuit' },
  { query: '80.2.323', kind: 'Circuit' },
  { query: '30.2.275', kind: 'Circuit' },
  { query: POD, kind: 'Processor' },
  { query: '2.2.400', kind: 'Circuit' },
]

const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

function processorByIdx(idx: number): { address: string; name: string } {
  return indexDb().prepare('SELECT address, name FROM processors WHERE idx = ?').get(idx) as { address: string; name: string }
}

function strip(v: Verdict): Verdict {
  return { ...v, findings: v.findings.filter((f) => !HIDDEN_CODES.has(f.code)) }
}

let casesCache: Case[] | undefined

export function cases(): Case[] {
  if (casesCache) return casesCache
  const db = indexDb()
  casesCache = CASES.map(({ query, kind }) => {
    if (query.startsWith('0x')) {
      const p = db.prepare('SELECT name FROM processors WHERE address = ?').get(query) as { name: string }
      return { query, kind, name: `${p.name} · ${short(query)}`, verdict: strip(check(db, { kind: 'processor', address: query })) }
    }
    const [id, , idx] = query.split('.').map(Number) as [number, number, number]
    const p = processorByIdx(idx)
    return { query, kind, name: `${p.name} #${id}`, verdict: strip(check(db, { kind: 'circuit', processor: p.address, id })) }
  })
  return casesCache
}

export interface Panels {
  copies: { first: number; rows: number[]; circuits: number; wallets: number }
  twins: { rows: { name: string; netlist: string; fp: string }[] }
  rank: { task: string; rows: { rank: number; circuit: number; cost: number }[] }
  lookalikes: { rows: { address: string; deployer: string; circuits: number; official: boolean }[] }
}

let panelsCache: Panels | undefined

/** Small real data sets for the four feature cards. */
export function panels(): Panels {
  if (panelsCache) return panelsCache
  const db = indexDb()
  const v = check(db, { kind: 'circuit', processor: POD, id: 1961 })
  const copy = v.findings.find((f) => f.code === 'COPY_OF_EARLIER')!.data as { circuits: number; wallets: number; firstId: number; sample: { id: number }[] }

  const twinA = processorByIdx(80)
  const twinRows = [
    { processor: twinA.address, id: 58, name: `${twinA.name} #58` },
    { processor: '0xf044d395c91e77459e6b2155015e14f0dd9b349f', id: 53, name: '' },
  ].map((t) => {
    const r = db
      .prepare('SELECT c.netlist_id AS n, nl.fp_hash AS fp, p.name AS pname FROM circuits c JOIN netlists nl ON nl.netlist_id = c.netlist_id JOIN processors p ON p.address = c.processor WHERE c.processor = ? AND c.id = ?')
      .get(t.processor, t.id) as { n: string; fp: string; pname: string }
    return { name: t.name || `${r.pname} #${t.id}`, netlist: short(r.n), fp: short(r.fp) }
  })

  const rankRows = (
    db
      .prepare(
        `SELECT d.cost AS cost, MIN(pc.circuit_id) AS circuit FROM pod_designs d
         JOIN circuits c ON c.netlist_id = d.netlist_id AND c.processor = ?
         JOIN pod_circuits pc ON pc.processor = c.processor AND pc.circuit_id = c.id AND pc.task_id = d.task_id
         WHERE d.task_id = 48 AND d.passes = 1 GROUP BY d.netlist_id ORDER BY d.cost, MIN(pc.start_block) LIMIT 5`,
      )
      .all(POD) as { cost: number; circuit: number }[]
  ).map((r, i) => ({ rank: i + 1, circuit: r.circuit, cost: r.cost }))

  const official = v.findings.find((f) => f.code === 'OFFICIAL_PROCESSOR')!.data as {
    deployer: string
    others: { address: string; deployer: string; circuits: number }[]
  }
  const podCircuits = (db.prepare('SELECT COUNT(*) AS n FROM circuits WHERE processor = ? AND missing IS NULL').get(POD) as { n: number }).n

  panelsCache = {
    copies: { first: copy.firstId, rows: copy.sample.slice(1, 4).map((s) => s.id).concat(1961), circuits: copy.circuits + 1, wallets: copy.wallets },
    twins: { rows: twinRows },
    rank: { task: 'GC-048', rows: rankRows },
    lookalikes: {
      rows: [
        { address: short(POD), deployer: short(official.deployer), circuits: podCircuits, official: true },
        ...official.others.map((o) => ({ address: short(o.address), deployer: short(o.deployer), circuits: o.circuits, official: false })),
      ],
    },
  }
  return panelsCache
}

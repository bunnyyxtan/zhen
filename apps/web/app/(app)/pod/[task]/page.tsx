import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { KNOWN_PROCESSORS } from '@zhen/indexer'
import { CostLadder } from '@/components/Viz'
import { podBoard } from '@/lib/pod'
import type { DesignStatus } from '@/lib/pod'
import { pathFor } from '@/lib/public-verdict'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'

export const dynamic = 'force-dynamic'

const POD = Object.keys(KNOWN_PROCESSORS)[0]!
type Params = Promise<{ task: string }>

const load = cache((raw: string) => (/^\d{1,4}$/.test(raw) ? podBoard(Number(raw)) : undefined))

const STATUS: Record<DesignStatus, string> = {
  leading: 'Leading revealed design',
  'tie-later': 'Same cost, started later',
  ranked: 'Higher cost',
  ref: 'Uses REF, not eligible',
  fails: 'Fails FabX vectors',
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const b = load((await params).task)
  if (!b) return {}
  return pageMeta(`${b.task.code} designs ranked by cost`, `${b.task.passing} designs pass FabX’s test vectors for ${b.task.code}. The lowest cost earns the task bonus.`, `/pod/${b.task.id}`)
}

export default async function PodTaskPage({ params }: { params: Params }) {
  const b = load((await params).task)
  if (!b) notFound()
  const { task, rows } = b
  const short = (h: string): string => `${h.slice(0, 10)}…${h.slice(-6)}`

  return (
    <>
      <nav className="vp__crumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <a href="/pod">PoD tasks</a>
          </li>
          <li>
            <span aria-current="page">{task.code}</span>
          </li>
        </ol>
      </nav>
      <header className="pg-head">
        <h1>
          {task.code} {task.title ? <span className="pg-head__sub">{task.title}</span> : null}
        </h1>
        <p>
          {task.nIn} inputs, {task.nOut} outputs, {task.cycles} {task.cycles === 1 ? 'cycle' : 'cycles'}. Designs are ranked by cost among those that
          pass FabX’s test vectors; the lowest cost, started first, earns the task bonus.
        </p>
      </header>

      <section className="kpis kpis--4" aria-label="Task in numbers">
        <div className="kpi">
          <p className="kpi__label">Designs revealed</p>
          <p className="kpi__value">{fmt(task.designs)}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">Pass FabX vectors</p>
          <p className="kpi__value">{fmt(task.passing)}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">Lowest cost</p>
          <p className="kpi__value">{task.bestCost != null ? fmt(task.bestCost) : '—'}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">Circuits mined</p>
          <p className="kpi__value">{fmt(task.circuits)}</p>
        </div>
      </section>

      <section className="panel-app" aria-labelledby="ladder-h">
        <header className="panel-app__head">
          <h2 id="ladder-h">Cost ladder</h2>
          <p>Every design that passes FabX’s vectors, on a log cost axis.</p>
        </header>
        <CostLadder
          points={rows
            .filter((r) => r.rank !== null && r.cost !== null)
            .map((r) => ({ id: r.netlistId, cost: r.cost!, circuits: r.circuits, lead: r.status === 'leading', label: `Rank ${r.rank} · C ${fmt(r.cost!)} · ${fmt(r.circuits)} circuits` }))}
        />
      </section>

      <section className="panel-app panel-app--flush" aria-label="Designs">
        <table className="tbl tbl--dir">
          <thead>
            <tr>
              <th scope="col" className="num">
                Rank
              </th>
              <th scope="col">Design (netlist)</th>
              <th scope="col" className="num">
                Cost C
              </th>
              <th scope="col">Status</th>
              <th scope="col">First circuit</th>
              <th scope="col" className="num">
                Started at block
              </th>
              <th scope="col" className="num">
                Circuits with it
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.netlistId} data-status={r.status}>
                <td className="num">{r.rank ?? '—'}</td>
                <td>
                  <a className="mono" href={pathFor({ kind: 'netlist', netlistId: r.netlistId })}>
                    {short(r.netlistId)}
                  </a>
                </td>
                <td className="num">{r.cost != null ? fmt(r.cost) : '—'}</td>
                <td>
                  <span className="status" data-status={r.status}>
                    {STATUS[r.status]}
                    {r.status === 'fails' && r.failedVector != null ? ` (vector ${r.failedVector})` : ''}
                  </span>
                </td>
                <td>
                  <a href={pathFor({ kind: 'circuit', processor: POD, id: r.firstId })}>#{r.firstId}</a>
                </td>
                <td className="num">{fmt(r.firstStart)}</td>
                <td className="num">{fmt(r.circuits)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="note-app">Designs still sealed in a FabX commitment are not visible until revealed, so this ranking can change after a reveal.</p>
    </>
  )
}

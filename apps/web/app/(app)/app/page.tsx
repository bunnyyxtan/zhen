import type { Metadata } from 'next'
import { pathFor } from '@/lib/public-verdict'
import { nameGroups, processorList, topNetlists } from '@/lib/explore'
import { pageMeta } from '@/lib/share'
import { fmt, indexStats } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'Overview of TapeOut on X Layer',
  'Every TapeOut processor and circuit on X Layer, the netlists repeated most often and the names shared by several processors.',
  '/app',
)

const short = (h: string, a = 6, b = 4): string => `${h.slice(0, a)}…${h.slice(-b)}`

export default function OverviewPage() {
  const s = indexStats()
  const netlists = topNetlists(8)
  const names = nameGroups(8)
  const largest = processorList('', 'circuits', 1, 6).rows
  const newest = processorList('', 'newest', 1, 6).rows
  const tiles: readonly (readonly [string, string, string])[] = [
    ['Processors', fmt(s.processors), 'Deployed through the TapeOut factory'],
    ['Circuits', fmt(s.circuits), 'Taped out on those processors'],
    ['Distinct netlists', fmt(s.uniqueNetlists), 'Different circuit bytes'],
    ['Repeat an earlier netlist', fmt(s.copies), `${Math.round((s.copies / Math.max(1, s.circuits)) * 100)}% of all circuits`],
    ['Shared processor names', fmt(s.nameGroups), 'Names used by more than one processor'],
    ['Use the FabX PoD processor’s name', fmt(s.podLookalikes), 'Processors from other deployers'],
  ]

  return (
    <>
      <header className="pg-head">
        <h1>Overview</h1>
        <p>All of TapeOut on X Layer, read at block {fmt(s.block)}. Open any row for its own page and verdict.</p>
      </header>

      <section className="kpis" aria-label="The index in numbers">
        {tiles.map(([label, value, note]) => (
          <div key={label} className="kpi">
            <p className="kpi__label">{label}</p>
            <p className="kpi__value">{value}</p>
            <p className="kpi__note">{note}</p>
          </div>
        ))}
      </section>

      <div className="panels">
        <section className="panel-app" aria-labelledby="nl-h">
          <header className="panel-app__head">
            <h2 id="nl-h">Most repeated netlists</h2>
            <p>The same circuit bytes, taped out many times.</p>
          </header>
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">Netlist</th>
                <th scope="col" className="num">
                  Circuits
                </th>
                <th scope="col" className="num">
                  Processors
                </th>
                <th scope="col" className="num">
                  Holders
                </th>
              </tr>
            </thead>
            <tbody>
              {netlists.map((n) => (
                <tr key={n.netlistId}>
                  <td>
                    <a className="mono" href={pathFor({ kind: 'netlist', netlistId: n.netlistId })}>
                      {short(n.netlistId, 10, 6)}
                    </a>
                  </td>
                  <td className="num">{fmt(n.circuits)}</td>
                  <td className="num">{fmt(n.processors)}</td>
                  <td className="num">{fmt(n.holders)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel-app" aria-labelledby="nm-h">
          <header className="panel-app__head">
            <h2 id="nm-h">Names shared by several processors</h2>
            <p>Check the deployer before trusting a name.</p>
          </header>
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" className="num">
                  Processors
                </th>
                <th scope="col" className="num">
                  Deployers
                </th>
              </tr>
            </thead>
            <tbody>
              {names.map((n) => (
                <tr key={n.name}>
                  <td>
                    <a href={`/p?q=${encodeURIComponent(n.name)}`}>{n.name}</a>
                  </td>
                  <td className="num">{fmt(n.processors)}</td>
                  <td className="num">{fmt(n.deployers)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <ProcessorPanel id="big-h" title="Largest processors" note="By circuits taped out." rows={largest} more="/p?sort=circuits" />
        <ProcessorPanel id="new-h" title="Newest processors" note="Most recently deployed." rows={newest} more="/p?sort=newest" />
      </div>
    </>
  )
}

function ProcessorPanel({ id, title, note, rows, more }: { id: string; title: string; note: string; rows: ReturnType<typeof processorList>['rows']; more: string }) {
  return (
    <section className="panel-app" aria-labelledby={id}>
      <header className="panel-app__head">
        <h2 id={id}>{title}</h2>
        <p>{note}</p>
      </header>
      <table className="tbl">
        <thead>
          <tr>
            <th scope="col">Processor</th>
            <th scope="col" className="num">
              Circuits
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.address}>
              <td>
                <a href={pathFor({ kind: 'processor', address: r.address })}>{r.name || 'Unnamed processor'}</a>
                <span className="tbl__sub mono">{short(r.address)}</span>
              </td>
              <td className="num">{fmt(r.circuits)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <a className="panel-app__more" href={more}>
        All processors
      </a>
    </section>
  )
}

import type { Metadata } from 'next'
import { Bar, HeatCells, HeatField } from '@/components/Viz'
import { heatField, heatStep, nameGroups, processorList, topNetlists } from '@/lib/explore'
import { pathFor } from '@/lib/public-verdict'
import { pageMeta } from '@/lib/share'
import { fmt, indexStats } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'Overview of TapeOut on X Layer',
  'Every TapeOut processor on X Layer as a heat field of shared netlists, the netlists repeated most often and the names several processors use.',
  '/app',
)

const short = (h: string, a = 6, b = 4): string => `${h.slice(0, a)}…${h.slice(-b)}`

export default function OverviewPage() {
  const s = indexStats()
  const cells = heatField()
  const shared = cells.reduce((n, c) => n + c.shared, 0)
  const pct = Math.round((shared / Math.max(1, s.circuits)) * 100)
  const netlists = topNetlists(8)
  const names = nameGroups(7)
  const largest = processorList('', 'circuits', 1, 7).rows
  const newest = processorList('', 'newest', 1, 7).rows

  return (
    <>
      <header className="pg-head pg-head--row">
        <div>
          <h1>Overview</h1>
          <p>All of TapeOut on X Layer. Every cell, row and name opens its own page and verdict.</p>
        </div>
        <span className="live">
          <i aria-hidden="true" />
          Read at block {fmt(s.block)}
        </span>
      </header>

      <section className="panel-app heatmap" aria-labelledby="heat-h">
        <div className="heat__copy">
          <h2 id="heat-h" className="eyebrow">
            Shared netlists, by processor
          </h2>
          <p className="heat__figure">
            {pct}
            <span>%</span>
          </p>
          <p className="heat__lede">of all {fmt(s.circuits)} circuits carry a netlist that another circuit also carries.</p>
          <dl className="heat__facts">
            <div>
              <dt>Processors</dt>
              <dd>{fmt(s.processors)}</dd>
            </div>
            <div>
              <dt>Distinct netlists</dt>
              <dd>{fmt(s.uniqueNetlists)}</dd>
            </div>
            <div>
              <dt>Use the FabX PoD processor’s name</dt>
              <dd>{fmt(s.podLookalikes)}</dd>
            </div>
          </dl>
        </div>
        <div className="heat__field">
          <p className="heat__hint">One cell per processor, largest first. Hover for details, click to open.</p>
          <HeatField cells={cells} />
        </div>
      </section>

      <div className="panels panels--7-5">
        <section className="panel-app" aria-labelledby="nl-h">
          <header className="panel-app__head">
            <h2 id="nl-h">Most repeated netlists</h2>
            <p>The same circuit bytes, taped out again and again.</p>
          </header>
          <ol className="rank">
            {netlists.map((n, i) => (
              <li key={n.netlistId}>
                <span className="rank__n">{i + 1}</span>
                <a className="mono" href={pathFor({ kind: 'netlist', netlistId: n.netlistId })}>
                  {short(n.netlistId, 10, 6)}
                </a>
                <Bar value={n.circuits} max={netlists[0]?.circuits ?? 1} hot={i === 0} />
                <span className="rank__v">{fmt(n.circuits)}</span>
                <span className="rank__meta">
                  {fmt(n.processors)} {n.processors === 1 ? 'processor' : 'processors'} · {fmt(n.holders)} holders
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="panel-app" aria-labelledby="nm-h">
          <header className="panel-app__head">
            <h2 id="nm-h">Names several processors use</h2>
            <p>Check the deployer before trusting a name.</p>
          </header>
          <ul className="names">
            {names.map((n) => (
              <li key={n.name}>
                <a href={`/p?q=${encodeURIComponent(n.name)}`}>{n.name}</a>
                <span className="names__dots" role="img" aria-label={`${n.processors} processors from ${n.deployers} deployers`}>
                  {Array.from({ length: n.processors }, (_, i) => (
                    <i key={i} />
                  ))}
                </span>
                <span className="names__v">
                  {n.processors} from {n.deployers} {n.deployers === 1 ? 'deployer' : 'deployers'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="panels">
        <ProcessorPanel id="big-h" title="Largest processors" note="By circuits taped out." rows={largest} more="/p?sort=circuits" />
        <ProcessorPanel id="new-h" title="Newest processors" note="Most recently deployed." rows={newest} more="/p?sort=newest" />
      </div>
    </>
  )
}

function ProcessorPanel({ id, title, note, rows, more }: { id: string; title: string; note: string; rows: ReturnType<typeof processorList>['rows']; more: string }) {
  const max = Math.max(...rows.map((r) => r.circuits), 1)
  return (
    <section className="panel-app" aria-labelledby={id}>
      <header className="panel-app__head panel-app__head--row">
        <div>
          <h2 id={id}>{title}</h2>
          <p>{note}</p>
        </div>
        <a className="panel-app__more" href={more}>
          All processors
        </a>
      </header>
      <ul className="plist">
        {rows.map((r) => (
          <li key={r.address}>
            <a href={pathFor({ kind: 'processor', address: r.address })}>
              <span className="plist__name">{r.name || 'Unnamed processor'}</span>
              <span className="plist__addr mono">{short(r.address)}</span>
            </a>
            <HeatCells step={heatStep(r.circuits, r.shared)} />
            <Bar value={r.circuits} max={max} />
            <span className="plist__v">{fmt(r.circuits)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

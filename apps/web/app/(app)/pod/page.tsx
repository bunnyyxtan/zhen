import type { Metadata } from 'next'
import { podTasks } from '@/lib/pod'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'FabX PoD tasks',
  'Every FabX proof-of-design task with mined designs: how many pass FabX’s test vectors and the lowest cost so far.',
  '/pod',
)

export default function PodTasksPage() {
  const tasks = podTasks().filter((t) => t.designs > 0)
  return (
    <>
      <header className="pg-head">
        <h1>PoD tasks</h1>
        <p>
          FabX pays a task bonus only to the lowest-cost design that passes its test vectors. Before you buy a mining circuit, open its task to see
          where its design ranks.
        </p>
      </header>

      <section className="panel-app panel-app--flush" aria-label="Tasks">
        <table className="tbl tbl--dir">
          <thead>
            <tr>
              <th scope="col">Task</th>
              <th scope="col">Kind</th>
              <th scope="col" className="num">
                In / out
              </th>
              <th scope="col" className="num">
                Designs
              </th>
              <th scope="col" className="num">
                Passing
              </th>
              <th scope="col" className="num">
                Lowest cost
              </th>
              <th scope="col" className="num">
                Circuits mined
              </th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((t) => (
              <tr key={t.id}>
                <td>
                  <a href={`/pod/${t.id}`}>{t.code}</a>
                  {t.title ? <span className="tbl__sub">{t.title}</span> : null}
                </td>
                <td>{t.kind === 'comb' ? 'Combinational' : t.kind === 'seq' ? 'Sequential' : t.kind}</td>
                <td className="num">
                  {t.nIn} / {t.nOut}
                </td>
                <td className="num">{fmt(t.designs)}</td>
                <td className="num">{fmt(t.passing)}</td>
                <td className="num">{t.bestCost != null ? fmt(t.bestCost) : '—'}</td>
                <td className="num">{fmt(t.circuits)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="note-app">Designs still sealed in a FabX commitment are not visible until revealed, so a ranking can change after a reveal.</p>
    </>
  )
}

import type { Metadata } from 'next'
import { Pager } from '@/components/VerdictPage'
import { Bar, HeatCells } from '@/components/Viz'
import { heatStep, PROCESSOR_SORTS, processorList } from '@/lib/explore'
import type { ProcessorSort } from '@/lib/explore'
import { pathFor } from '@/lib/public-verdict'
import { pageParam } from '@/lib/records'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'TapeOut processors on X Layer',
  'Every processor deployed through the TapeOut factory: its circuits, its deployer and the other processors that use its name.',
  '/p',
)

const SIZE = 50
const SORT_LABEL: Record<ProcessorSort, string> = { circuits: 'Most circuits', newest: 'Newest', oldest: 'Oldest', name: 'Name' }
const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

type Search = Promise<Record<string, string | string[] | undefined>>
const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] : v) ?? ''

export default async function ProcessorsPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams
  const q = one(sp.q).slice(0, 80)
  const sortRaw = one(sp.sort)
  const sort: ProcessorSort = (PROCESSOR_SORTS as readonly string[]).includes(sortRaw) ? (sortRaw as ProcessorSort) : 'circuits'
  const page = pageParam(sp.page)
  const { rows, total } = processorList(q, sort, page, SIZE)
  const maxCircuits = Math.max(1, ...rows.map((r) => r.circuits))
  const base = `/p?${new URLSearchParams({ ...(q ? { q } : {}), sort }).toString()}`

  return (
    <>
      <header className="pg-head">
        <h1>Processors</h1>
        <p>Every processor deployed through the TapeOut factory. A name shared with other processors is worth checking against its deployer.</p>
      </header>

      <form className="toolbar" action="/p" method="get" role="search">
        <label htmlFor="p-q" className="sr-only">
          Filter by name or address
        </label>
        <input id="p-q" name="q" defaultValue={q} placeholder="Filter by name or 0x address" autoComplete="off" spellCheck={false} />
        <label htmlFor="p-sort" className="sr-only">
          Sort
        </label>
        <select id="p-sort" name="sort" defaultValue={sort}>
          {PROCESSOR_SORTS.map((k) => (
            <option key={k} value={k}>
              {SORT_LABEL[k]}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn--secondary">
          Apply
        </button>
        <span className="toolbar__count" aria-live="polite">
          {fmt(total)} {total === 1 ? 'processor' : 'processors'}
        </span>
      </form>

      <section className="panel-app panel-app--flush" aria-label="Processors">
        {rows.length === 0 ? (
          <p className="empty">No processor matches “{q}”.</p>
        ) : (
          <table className="tbl tbl--dir">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Address</th>
                <th scope="col" className="num">
                  Circuits
                </th>
                <th scope="col">Shared netlists</th>
                <th scope="col">Deployer</th>
                <th scope="col" className="num">
                  Created at block
                </th>
                <th scope="col">Name shared</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.address}>
                  <td>
                    <a href={pathFor({ kind: 'processor', address: r.address })}>{r.name || 'Unnamed processor'}</a>
                    <span className="tbl__sub">Index {r.idx}</span>
                  </td>
                  <td className="mono">{short(r.address)}</td>
                  <td className="num">
                    <span className="num-bar">
                      {fmt(r.circuits)}
                      <Bar value={Math.log10(r.circuits + 1)} max={Math.log10(maxCircuits + 1)} />
                    </span>
                  </td>
                  <td>
                    <span className="heat-cell">
                      <HeatCells step={heatStep(r.circuits, r.shared)} />
                      <span className="muted">{r.circuits ? `${Math.round((r.shared / r.circuits) * 100)}%` : '—'}</span>
                    </span>
                  </td>
                  <td className="mono">{r.creator ? short(r.creator) : '—'}</td>
                  <td className="num">{r.createdBlock != null ? fmt(r.createdBlock) : '—'}</td>
                  <td>{r.namesakes > 0 ? <span className="tag">With {r.namesakes} more</span> : <span className="muted">No</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <Pager base={base} page={page} total={total} size={SIZE} />
    </>
  )
}

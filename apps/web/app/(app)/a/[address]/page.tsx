import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { Pager, RecordList } from '@/components/VerdictPage'
import { pathFor } from '@/lib/public-verdict'
import { addressSummary, deployedProcessors, heldCircuits, holdersAsOf, PAGE_SIZE, pageParam } from '@/lib/records'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'

export const dynamic = 'force-dynamic'

type Params = Promise<{ address: string }>
type Search = Promise<Record<string, string | string[] | undefined>>

const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { address } = await params
  if (!ADDRESS.test(address)) return {}
  const a = address.toLowerCase()
  return { ...pageMeta(`Address ${short(a)}`, 'TapeOut circuits this address holds and processors it deployed on X Layer.', `/a/${a}`), robots: { index: false } }
}

export default async function AddressPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { address } = await params
  if (!ADDRESS.test(address)) notFound()
  const a = address.toLowerCase()
  if (address !== a) permanentRedirect(`/a/${a}`)
  const page = pageParam((await searchParams).page)
  const sum = addressSummary(a)
  const held = sum.circuits > 0 ? heldCircuits(a, page) : []
  const deployed = sum.deployed > 0 ? deployedProcessors(a) : []
  const asOf = holdersAsOf()

  return (
    <>
      <nav className="vp__crumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <a href="/check">Check</a>
          </li>
          <li>
            <span aria-current="page">Address</span>
          </li>
        </ol>
      </nav>
      <header className="pg-head">
        <h1 className="mono-h">{short(a)}</h1>
        <p>
          <span className="mono">{a}</span> ·{' '}
          <a href={`https://www.okx.com/web3/explorer/xlayer/address/${a}`} rel="noopener noreferrer">
            View on the X Layer explorer
          </a>
        </p>
      </header>

      <section className="kpis" aria-label="This address in the index">
        <div className="kpi">
          <p className="kpi__label">Circuits held</p>
          <p className="kpi__value">{fmt(sum.circuits)}</p>
          <p className="kpi__note">{asOf ? `As of block ${fmt(asOf)}` : 'From the snapshot'}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">On processors</p>
          <p className="kpi__value">{fmt(sum.processors)}</p>
          <p className="kpi__note">Distinct processors among them</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">Processors deployed</p>
          <p className="kpi__value">{fmt(sum.deployed)}</p>
          <p className="kpi__note">Through the TapeOut factory</p>
        </div>
      </section>

      {sum.circuits === 0 && sum.deployed === 0 ? (
        <p className="panel-app empty">This address holds no circuit and deployed no processor in the index.</p>
      ) : null}

      {deployed.length > 0 ? (
        <section className="panel-app" aria-labelledby="dep-h">
          <header className="panel-app__head">
            <h2 id="dep-h">Processors deployed</h2>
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
              {deployed.map((p) => (
                <tr key={p.address}>
                  <td>
                    <a href={pathFor({ kind: 'processor', address: p.address })}>{p.name || 'Unnamed processor'}</a>
                    <span className="tbl__sub mono">{short(p.address)}</span>
                  </td>
                  <td className="num">{fmt(p.circuits)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {held.length > 0 ? (
        <RecordList
          id="held-h"
          title="Circuits held"
          note="Open a circuit for its own verdict. The count beside each one is how many other circuits in the index carry the same netlist."
          rows={held.map((r) => ({
            key: `${r.processor}-${r.id}`,
            href: pathFor({ kind: 'circuit', processor: r.processor, id: r.id }),
            label: `${r.processorName || 'Unnamed processor'} #${r.id}`,
            sub: `${r.id}.2.${r.idx}`,
            ...(r.shared > 0 ? { tag: `Netlist shared by ${fmt(r.shared)} more` } : {}),
          }))}
          pager={<Pager base={`/a/${a}`} page={page} total={sum.circuits} size={PAGE_SIZE} />}
        />
      ) : null}
    </>
  )
}

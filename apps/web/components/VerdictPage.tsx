import type { ReactNode } from 'react'
import type { Verdict } from '@zhen/indexer'
import { KitScripts } from './KitScripts'
import { Footer, Nav } from './SiteChrome'
import { VerdictView } from './VerdictView'

export interface Crumb {
  readonly label: string
  readonly href?: string
}

export interface Fact {
  readonly label: string
  readonly value: ReactNode
}

interface VerdictPageProps {
  crumbs: readonly Crumb[]
  title: string
  sub: string
  facts: readonly Fact[]
  /** The public verdict, or a sentence saying why there is none yet. */
  verdict: Verdict | string
  apiHref: string
  children?: ReactNode
}

/** One subject's page: what it is, its verdict, the facts behind it, and related records under it. */
export function VerdictPage({ crumbs, title, sub, facts, verdict, apiHref, children }: VerdictPageProps) {
  return (
    <>
      <Nav />
      <main id="top" className="vp">
        <section className="section vp__top" aria-labelledby="vp-h">
          <div className="wrap">
            <nav className="vp__crumbs" aria-label="Breadcrumb">
              <ol>
                {crumbs.map((c, i) => (
                  <li key={`${i}-${c.label}`}>
                    {c.href ? <a href={c.href}>{c.label}</a> : <span aria-current="page">{c.label}</span>}
                  </li>
                ))}
              </ol>
            </nav>
            <div className="vp__head">
              <h1 id="vp-h">{title}</h1>
              <p className="vp__sub">{sub}</p>
            </div>
            <div className="grid vp__body">
              <div className="span-8">
                <div className="ui ui-zhen vp__card">
                  {typeof verdict === 'string' ? (
                    <div className="vp__empty" role="status">
                      <p className="vd__title">Not in the index yet</p>
                      <p className="vd__detail">{verdict}</p>
                    </div>
                  ) : (
                    <VerdictView verdict={verdict} />
                  )}
                </div>
              </div>
              <aside className="span-4 vp__side" aria-label="Details">
                <dl className="vp__facts">
                  {facts.map((f) => (
                    <div key={f.label}>
                      <dt>{f.label}</dt>
                      <dd>{f.value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="vp__actions">
                  <a className="btn btn--secondary" href="/check">
                    Check another
                  </a>
                  <a className="link" href={apiHref}>
                    This verdict as JSON
                  </a>
                </div>
              </aside>
            </div>
          </div>
        </section>
        {children}
      </main>
      <Footer />
      <KitScripts />
    </>
  )
}

export interface ListRow {
  readonly key: string
  readonly href: string
  readonly label: string
  readonly sub: string
  readonly tag?: string
}

/** A list of related records (circuits of a processor, holders of a netlist), each linking to its own page. */
export function RecordList({ id, title, note, rows, pager }: { id: string; title: string; note: string; rows: readonly ListRow[]; pager?: ReactNode }) {
  return (
    <section className="section vp__more" aria-labelledby={id}>
      <div className="wrap">
        <div className="vp__more-head">
          <h2 id={id}>{title}</h2>
          <p className="muted">{note}</p>
        </div>
        <ul className="ui ui-zhen vp__list">
          {rows.map((r) => (
            <li key={r.key}>
              <a href={r.href}>
                <span className="vp__list-label">{r.label}</span>
                <span className="vp__list-sub">{r.sub}</span>
                {r.tag ? <em>{r.tag}</em> : null}
              </a>
            </li>
          ))}
        </ul>
        {pager}
      </div>
    </section>
  )
}

/** Previous / next links for a paged list; `total` is the record count. */
export function Pager({ base, page, total, size }: { base: string; page: number; total: number; size: number }) {
  const last = Math.max(1, Math.ceil(total / size))
  if (last === 1) return null
  return (
    <nav className="vp__pager" aria-label="Pages">
      {page > 1 ? <a href={`${base}?page=${page - 1}`}>Previous</a> : <span />}
      <span>
        Page {page} of {last}
      </span>
      {page < last ? <a href={`${base}?page=${page + 1}`}>Next</a> : <span />}
    </nav>
  )
}

const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

/** An address shown short, with an X Layer explorer link and the full value on hover. */
export function Addr({ value, href }: { value: string; href?: string }) {
  const to = href ?? `https://www.okx.com/web3/explorer/xlayer/address/${value}`
  return (
    <a className="vp__addr" href={to} title={value} {...(href ? {} : { rel: 'noopener noreferrer' })}>
      {short(value)}
    </a>
  )
}

import type { ReactNode } from 'react'
import type { Verdict } from '@zhen/indexer'
import { pick, localize } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import { fmt, indexStats } from '@/lib/stats'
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
  lang: Lang
  /** Shown under the actions in the side column (the seller badge). */
  badge?: ReactNode
  children?: ReactNode
}

/** One subject's page: what it is, its verdict, the facts behind it, and related records under it. */
export function VerdictPage({ crumbs, title, sub, facts, verdict, apiHref, lang, badge, children }: VerdictPageProps) {
  const t = pick(lang)
  return (
    <>
        <section className="section vp__top" aria-labelledby="vp-h">
          <div className="wrap">
            <nav className="vp__crumbs" aria-label={t('Breadcrumb', '位置')}>
              <ol>
                {crumbs.map((c, i) => (
                  <li key={`${i}-${c.label}`}>
                    {c.href ? <a href={localize(lang, c.href)}>{c.label}</a> : <span aria-current="page">{c.label}</span>}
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
                      <p className="vd__title">{t('Not in the index', '索引中没有')}</p>
                      <p className="vd__detail">
                        {t(
                          verdict,
                          `索引中还没有它。当前快照读取于 X Layer 区块 ${fmt(indexStats().block)}；之后创建的内容会在下次刷新时出现。`,
                        )}
                      </p>
                    </div>
                  ) : (
                    <VerdictView verdict={verdict} lang={lang} />
                  )}
                </div>
              </div>
              <aside className="span-4 vp__side" aria-label={t('Details', '详情')}>
                <dl className="vp__facts">
                  {facts.map((f) => (
                    <div key={f.label}>
                      <dt>{f.label}</dt>
                      <dd>{f.value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="vp__actions">
                  <a className="btn btn--secondary" href={localize(lang, '/check')}>
                    {t('Check another', '检查另一个')}
                  </a>
                  <a className="link" href={apiHref}>
                    {t('This verdict as JSON', '这个结果的 JSON')}
                  </a>
                </div>
                {badge}
              </aside>
            </div>
          </div>
        </section>
        {children}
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
export function RecordList({ id, title, note, rows, pager, lang }: { id: string; title: string; note: string; rows: readonly ListRow[]; pager?: ReactNode; lang: Lang }) {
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
              <a href={localize(lang, r.href)}>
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
export function Pager({ base, page, total, size, lang }: { base: string; page: number; total: number; size: number; lang: Lang }) {
  const t = pick(lang)
  const last = Math.max(1, Math.ceil(total / size))
  if (last === 1) return null
  const to = localize(lang, base)
  const sep = to.includes('?') ? '&' : '?'
  return (
    <nav className="vp__pager" aria-label={t('Pages', '分页')}>
      {page > 1 ? <a href={`${to}${sep}page=${page - 1}`}>{t('Previous', '上一页')}</a> : <span />}
      <span>{t(`Page ${page} of ${last}`, `第 ${page} / ${last} 页`)}</span>
      {page < last ? <a href={`${to}${sep}page=${page + 1}`}>{t('Next', '下一页')}</a> : <span />}
    </nav>
  )
}

const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

/** An address shown short, linking to its page in the app (or to href), with the full value on hover. */
export function Addr({ value, href, lang }: { value: string; href?: string; lang: Lang }) {
  const to = localize(lang, href ?? `/a/${value.toLowerCase()}`)
  return (
    <a className="vp__addr" href={to} title={value}>
      {short(value)}
    </a>
  )
}

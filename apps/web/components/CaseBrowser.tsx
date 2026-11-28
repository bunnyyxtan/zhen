'use client'

import { useState } from 'react'
import type { Verdict } from '@zhen/indexer'
import { siteLink } from '@/lib/hosts'
import { localize, pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import { Heat, levelText, VerdictView } from './VerdictView'

export interface CaseRow {
  readonly query: string
  readonly name: string
  readonly kind: string
  readonly href: string
  readonly verdict: Verdict
}

const SHORT_LEVEL: Record<Verdict['level'], readonly [string, string]> = { danger: ['Issues', '有问题'], caution: ['Look closer', '值得细看'], clear: ['No issues', '没有问题'] }

type Filter = 'all' | Verdict['level']

/** The app frame: real cases from the index on the left, the open verdict on the right. */
export function CaseBrowser({ rows, lang }: { rows: readonly CaseRow[]; lang: Lang }) {
  const t = pick(lang)
  const [filter, setFilter] = useState<Filter>('all')
  const [openQuery, setOpenQuery] = useState<string>(rows[0]!.query)
  const counts = { danger: 0, caution: 0, clear: 0 }
  for (const r of rows) counts[r.verdict.level] += 1
  const visible = filter === 'all' ? rows : rows.filter((r) => r.verdict.level === filter)
  const current = visible.find((r) => r.query === openQuery) ?? visible[0]!

  const pickFilter = (next: Filter): void => {
    setFilter(next)
    const list = next === 'all' ? rows : rows.filter((r) => r.verdict.level === next)
    if (list.length > 0 && !list.some((r) => r.query === openQuery)) setOpenQuery(list[0]!.query)
  }

  return (
    <div className="ui ui-zhen app fill" data-visual="">
      <div className="app__pane app__pane--list">
        <div className="ui-panel ui-win">
          <div className="ui-win__bar">
            <span className="ui-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="ui-win__crumb">
              Zhen <i>/</i> <b>{t('Cases', '案例')}</b>
            </span>
          </div>
          <div className="ui-win__body">
            <nav className="ui-win__side" aria-label={t('Filter cases', '筛选案例')}>
              {(
                [
                  ['all', t('All', '全部'), rows.length],
                  ['danger', t('Issues', '有问题'), counts.danger],
                  ['caution', t('Closer look', '值得细看'), counts.caution],
                  ['clear', t('No issues', '没有问题'), counts.clear],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  className={`ui-win__nav${filter === key ? ' is-on' : ''}`}
                  aria-pressed={filter === key}
                  onClick={() => pickFilter(key)}
                >
                  {label}
                  <em>{count}</em>
                </button>
              ))}
            </nav>
            <div className="ui-win__main">
              <ul className="cb__rows" role="listbox" aria-label={t('Real cases from the index', '索引中的真实案例')}>
                {visible.map((r) => {
                  const selected = r.query === current.query
                  return (
                    <li key={r.query} role="option" aria-selected={selected}>
                      <button type="button" className="cb__row" data-on={selected || undefined} onClick={() => setOpenQuery(r.query)}>
                        <span className="cb__name">{r.name}</span>
                        <span className="cb__q">{r.kind === 'Processor' ? t('Processor', '处理器') : t('Circuit', '电路')} · {r.query.startsWith('0x') ? `${r.query.slice(0, 6)}…${r.query.slice(-4)}` : r.query}</span>
                        <span className="cb__st" data-level={r.verdict.level} title={levelText(r.verdict.level, lang)}>
                          <Heat level={r.verdict.level} />
                          {t(...SHORT_LEVEL[r.verdict.level])}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>
        </div>
      </div>
      <div className="app__pane app__pane--open">
        <div className="cb__open">
          <div className="cb__filters" role="group" aria-label={t('Filter cases', '筛选案例')}>
            {(
              [
                ['all', t('All', '全部'), rows.length],
                ['danger', t('Issues', '有问题'), counts.danger],
                ['caution', t('Closer look', '值得细看'), counts.caution],
                ['clear', t('No issues', '没有问题'), counts.clear],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                className={filter === key ? 'is-on' : undefined}
                aria-pressed={filter === key}
                onClick={() => pickFilter(key)}
              >
                {label} <span>{count}</span>
              </button>
            ))}
          </div>
          <label className="sr-only" htmlFor="case-pick">
            {t('Real case', '真实案例')}
          </label>
          <select id="case-pick" className="cb__pick" value={current.query} onChange={(e) => setOpenQuery(e.target.value)}>
            {visible.map((r) => (
              <option key={r.query} value={r.query}>
                {r.name} · {t(...SHORT_LEVEL[r.verdict.level])}
              </option>
            ))}
          </select>
          <VerdictView key={current.query} verdict={current.verdict} title={current.name} lang={lang} />
          <a className="link cb__more" href={siteLink(lang, current.href)}>
            {t('Open this verdict', '打开这个结果')}
          </a>
        </div>
      </div>
    </div>
  )
}

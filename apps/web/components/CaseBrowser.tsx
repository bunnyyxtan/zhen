'use client'

import { useState } from 'react'
import type { Verdict } from '@zhen/indexer'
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

/** The app frame: real cases from the index on the left, the open verdict on the right. */
export function CaseBrowser({ rows, lang }: { rows: readonly CaseRow[]; lang: Lang }) {
  const t = pick(lang)
  const [open, setOpen] = useState(0)
  const current = rows[open]!
  const counts = { danger: 0, caution: 0, clear: 0 }
  for (const r of rows) counts[r.verdict.level] += 1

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
            <nav className="ui-win__side" aria-hidden="true">
              <span className="ui-win__nav is-on">{t('All', '全部')}<em>{rows.length}</em></span>
              <span className="ui-win__nav">{t('Issues', '有问题')}<em>{counts.danger}</em></span>
              <span className="ui-win__nav">{t('Closer look', '值得细看')}<em>{counts.caution}</em></span>
              <span className="ui-win__nav">{t('No issues', '没有问题')}<em>{counts.clear}</em></span>
            </nav>
            <div className="ui-win__main">
              <ul className="cb__rows" role="listbox" aria-label={t('Real cases from the index', '索引中的真实案例')}>
                {rows.map((r, i) => (
                  <li key={r.query} role="option" aria-selected={i === open}>
                    <button type="button" className="cb__row" data-on={i === open || undefined} onClick={() => setOpen(i)}>
                      <span className="cb__name">{r.name}</span>
                      <span className="cb__q">{r.kind === 'Processor' ? t('Processor', '处理器') : t('Circuit', '电路')} · {r.query.startsWith('0x') ? `${r.query.slice(0, 6)}…${r.query.slice(-4)}` : r.query}</span>
                      <span className="cb__st" data-level={r.verdict.level} title={levelText(r.verdict.level, lang)}>
                        <Heat level={r.verdict.level} />
                        {t(...SHORT_LEVEL[r.verdict.level])}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
      <div className="app__pane app__pane--open">
        <div className="cb__open">
          <label className="sr-only" htmlFor="case-pick">
            {t('Real case', '真实案例')}
          </label>
          <select id="case-pick" className="cb__pick" value={open} onChange={(e) => setOpen(Number(e.target.value))}>
            {rows.map((r, i) => (
              <option key={r.query} value={i}>
                {r.name} · {t(...SHORT_LEVEL[r.verdict.level])}
              </option>
            ))}
          </select>
          <VerdictView key={current.query} verdict={current.verdict} title={current.name} lang={lang} />
          <a className="link cb__more" href={localize(lang, current.href)}>
            {t('Open this verdict', '打开这个结果')}
          </a>
        </div>
      </div>
    </div>
  )
}

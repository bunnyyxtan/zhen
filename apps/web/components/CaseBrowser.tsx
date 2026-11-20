'use client'

import { useState } from 'react'
import type { Verdict } from '@zhen/indexer'
import { Heat, LEVEL_TEXT, VerdictView } from './VerdictView'

export interface CaseRow {
  readonly query: string
  readonly name: string
  readonly kind: string
  readonly href: string
  readonly verdict: Verdict
}

const SHORT_LEVEL: Record<Verdict['level'], string> = { danger: 'Issues', caution: 'Look closer', clear: 'No issues' }

/** The app frame: real cases from the index on the left, the open verdict on the right. */
export function CaseBrowser({ rows }: { rows: readonly CaseRow[] }) {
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
              Zhen <i>/</i> <b>Cases</b>
            </span>
          </div>
          <div className="ui-win__body">
            <nav className="ui-win__side" aria-hidden="true">
              <span className="ui-win__nav is-on">All<em>{rows.length}</em></span>
              <span className="ui-win__nav">Issues<em>{counts.danger}</em></span>
              <span className="ui-win__nav">Closer look<em>{counts.caution}</em></span>
              <span className="ui-win__nav">No issues<em>{counts.clear}</em></span>
            </nav>
            <div className="ui-win__main">
              <ul className="cb__rows" role="listbox" aria-label="Real cases from the index">
                {rows.map((r, i) => (
                  <li key={r.query} role="option" aria-selected={i === open}>
                    <button type="button" className="cb__row" data-on={i === open || undefined} onClick={() => setOpen(i)}>
                      <span className="cb__name">{r.name}</span>
                      <span className="cb__q">{r.kind} · {r.query.startsWith('0x') ? `${r.query.slice(0, 6)}…${r.query.slice(-4)}` : r.query}</span>
                      <span className="cb__st" data-level={r.verdict.level} title={LEVEL_TEXT[r.verdict.level]}>
                        <Heat level={r.verdict.level} />
                        {SHORT_LEVEL[r.verdict.level]}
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
            Real case
          </label>
          <select id="case-pick" className="cb__pick" value={open} onChange={(e) => setOpen(Number(e.target.value))}>
            {rows.map((r, i) => (
              <option key={r.query} value={i}>
                {r.name} · {SHORT_LEVEL[r.verdict.level]}
              </option>
            ))}
          </select>
          <VerdictView key={current.query} verdict={current.verdict} title={current.name} />
          <a className="link cb__more" href={current.href}>
            Open this verdict
          </a>
        </div>
      </div>
    </div>
  )
}

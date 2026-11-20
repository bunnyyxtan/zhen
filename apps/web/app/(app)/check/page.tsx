import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { EXAMPLES } from '@/components/CheckBox'
import { RecordList } from '@/components/VerdictPage'
import { LEVEL_TEXT } from '@/components/VerdictView'
import { pathFor } from '@/lib/public-verdict'
import { pageMeta } from '@/lib/share'
import { cases } from '@/lib/showcase'
import { fmt, indexStats } from '@/lib/stats'
import { parseQuery } from '@/lib/subject'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMeta(
  'Check a TapeOut circuit or processor',
  'Paste a TapeOut name, a processor address or a circuit id. Zhen checks it against every circuit on X Layer.',
  '/check',
)

const FORMATS: readonly (readonly [string, string, string])[] = [
  ['Circuit name', '1961.2.323', 'TapeOut’s name: circuit id, 2, processor index'],
  ['Address', '0x87bf…f9a6', 'A processor contract, or a wallet: what it holds and deployed'],
  ['Circuit by address', '0x87bf…f9a6 #1961', 'Processor address and circuit id'],
  ['Netlist', '0xfb11…9c8f (32 bytes)', 'The hash of a circuit’s bytes'],
]

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function CheckPage({ searchParams }: { searchParams: Search }) {
  const raw = (await searchParams).q
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 200) ?? ''
  const subject = q ? parseQuery(q) : undefined
  if (subject && typeof subject !== 'string') redirect(pathFor(subject))
  const error = typeof subject === 'string' ? subject : undefined
  const s = indexStats()

  return (
    <>
      <header className="pg-head">
        <h1>Check</h1>
        <p>
          Before you pay for a circuit or processor, check it against all {fmt(s.circuits)} circuits and {fmt(s.processors)} processors in the index.
        </p>
      </header>

      <section className="panel-app ck2" aria-label="Check a subject">
        <form action="/check" method="get" role="search" className="ck2__form">
          <label htmlFor="ck2-q" className="ck2__label">
            What the seller gave you
          </label>
          <div className="ck2__row">
            <input
              id="ck2-q"
              name="q"
              defaultValue={q}
              placeholder="1961.2.323"
              autoComplete="off"
              spellCheck={false}
              required
              autoFocus={!q}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'ck2-error' : 'ck2-try'}
            />
            <button type="submit" className="btn btn--primary">
              Check
            </button>
          </div>
          {error ? (
            <p id="ck2-error" role="alert" className="ck2__error">
              {error}
            </p>
          ) : null}
          <p id="ck2-try" className="ck2__try">
            Try{' '}
            {EXAMPLES.map((x, i) => (
              <span key={x.query}>
                {i > 0 ? ', ' : ''}
                <a href={`/check?q=${encodeURIComponent(x.query)}`}>{x.label.toLowerCase()}</a>
              </span>
            ))}
            .
          </p>
        </form>
        <table className="tbl ck2__formats">
          <caption className="sr-only">What the check accepts</caption>
          <thead>
            <tr>
              <th scope="col">Accepts</th>
              <th scope="col">Looks like</th>
              <th scope="col">Meaning</th>
            </tr>
          </thead>
          <tbody>
            {FORMATS.map(([kind, eg, meaning]) => (
              <tr key={kind}>
                <th scope="row">{kind}</th>
                <td className="mono">{eg}</td>
                <td className="muted">{meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <RecordList
        id="cases-h"
        title="Real cases from the index"
        note="One of each kind of result. Each opens its own verdict page."
        rows={cases().map((c) => ({
          key: c.query,
          href: c.href,
          label: c.name,
          sub: `${c.kind} · ${c.query.startsWith('0x') ? `${c.query.slice(0, 6)}…${c.query.slice(-4)}` : c.query}`,
          tag: LEVEL_TEXT[c.verdict.level],
        }))}
      />
    </>
  )
}

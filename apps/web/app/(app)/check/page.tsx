import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import type { Verdict } from '@zhen/indexer'
import { Heat, LEVEL_TEXT } from '@/components/VerdictView'
import { topNetlists } from '@/lib/explore'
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

const POD = '0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6'
const short = (h: string, a = 6, b = 4): string => `${h.slice(0, a)}…${h.slice(-b)}`

/** What each level means, in words a buyer can act on. Never "safe": clear only says these checks found nothing. */
const MEANING: Record<Verdict['level'], string> = {
  danger: 'A copy of an earlier circuit, a look-alike of a known processor, or a mining design that fails its task.',
  caution: 'Worth checking before you pay, like a mining design that is not the cheapest for its task.',
  clear: 'None of these checks found a problem. Zhen does not judge what a circuit is worth.',
}

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function CheckPage({ searchParams }: { searchParams: Search }) {
  const raw = (await searchParams).q
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 200) ?? ''
  const subject = q ? parseQuery(q) : undefined
  if (subject && typeof subject !== 'string') redirect(pathFor(subject))
  const error = typeof subject === 'string' ? subject : undefined
  const s = indexStats()
  const netlist = topNetlists(1)[0]?.netlistId

  const accepts: readonly { kind: string; shown: string; query: string }[] = [
    { kind: 'Circuit name', shown: '1961.2.323', query: '1961.2.323' },
    { kind: 'Circuit by address', shown: `${short(POD)} #1961`, query: `${POD} #1961` },
    { kind: 'Processor or wallet', shown: short('0x00586a4c37039acbfc6ac135cadd49367abf390a'), query: '0x00586a4c37039acbfc6ac135cadd49367abf390a' },
    ...(netlist ? [{ kind: 'Netlist hash', shown: short(netlist, 8, 6), query: netlist }] : []),
  ]
  const levels: readonly Verdict['level'][] = ['danger', 'caution', 'clear']
  const all = cases()

  return (
    <>
      <header className="pg-head">
        <h1>Check</h1>
        <p>
          Before you pay for a circuit or processor, check it against all {fmt(s.circuits)} circuits and {fmt(s.processors)} processors on X Layer.
        </p>
      </header>

      <section className="panel-app ck3" aria-label="Check a subject">
        <form action="/check" method="get" role="search" className="ck3__form">
          <label htmlFor="ck3-q" className="ck3__label">
            What the seller gave you
          </label>
          <div className="ck3__row">
            <input
              id="ck3-q"
              name="q"
              defaultValue={q}
              placeholder="Circuit name, address, address #id or netlist hash"
              autoComplete="off"
              spellCheck={false}
              required
              autoFocus={!q}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'ck3-error' : 'ck3-accepts'}
            />
            <button type="submit" className="btn btn--primary">
              Check
            </button>
          </div>
          {error ? (
            <p id="ck3-error" role="alert" className="ck3__error">
              {error}
            </p>
          ) : null}
        </form>
        <div id="ck3-accepts" className="ck3__accepts">
          <p className="eyebrow">Accepts, try one</p>
          <ul>
            {accepts.map((a) => (
              <li key={a.kind}>
                <a href={`/check?q=${encodeURIComponent(a.query)}`}>
                  <span>{a.kind}</span>
                  <code>{a.shown}</code>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="levels-h" className="levels">
        <header className="levels__head">
          <h2 id="levels-h">What a verdict says</h2>
          <p>Every verdict has one of three levels. These are real cases from the index; each opens its verdict page.</p>
        </header>
        <div className="levels__cols">
          {levels.map((lv) => {
            const rows = all.filter((c) => c.verdict.level === lv)
            return (
              <section key={lv} className="level" data-level={lv} aria-label={LEVEL_TEXT[lv]}>
                <header className="level__head">
                  <span className="level__title">
                    <Heat level={lv} />
                    {LEVEL_TEXT[lv]}
                  </span>
                  <p>{MEANING[lv]}</p>
                </header>
                <ul className="level__list">
                  {rows.map((c) => (
                    <li key={c.query}>
                      <a href={c.href}>
                        <span className="level__name">{c.name.replace(/ · 0x.*$/, '')}</span>
                        <code>{c.query.startsWith('0x') ? short(c.query) : c.query}</code>
                        <span className="level__kind">{c.kind}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      </section>
    </>
  )
}

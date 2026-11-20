import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { CheckBox, EXAMPLES } from '@/components/CheckBox'
import { KitScripts } from '@/components/KitScripts'
import { Footer, Nav } from '@/components/SiteChrome'
import { RecordList } from '@/components/VerdictPage'
import { LEVEL_TEXT } from '@/components/VerdictView'
import { pathFor } from '@/lib/public-verdict'
import { cases } from '@/lib/showcase'
import { fmt, indexStats } from '@/lib/stats'
import { parseQuery } from '@/lib/subject'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Check a TapeOut circuit or processor · Zhen',
  description: 'Paste a TapeOut name, a processor address or a circuit id. Zhen checks it against every circuit on X Layer.',
  alternates: { canonical: '/check' },
}

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function CheckPage({ searchParams }: { searchParams: Search }) {
  const raw = (await searchParams).q
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 200) ?? ''
  const subject = q ? parseQuery(q) : undefined
  if (subject && typeof subject !== 'string') redirect(pathFor(subject))
  const s = indexStats()

  return (
    <>
      <Nav />
      <main id="top" className="vp">
        <section className="section vp__top" aria-labelledby="check-h">
          <div className="wrap">
            <div className="vp__head">
              <h1 id="check-h">Check a circuit or processor</h1>
              <p className="vp__sub">
                Against all {fmt(s.circuits)} circuits and {fmt(s.processors)} processors on X Layer, read at block {fmt(s.block)}.
              </p>
            </div>
            <div className="vp__check">
              <CheckBox examples={EXAMPLES} value={q} {...(typeof subject === 'string' ? { error: subject } : {})} autoFocus={!q} />
            </div>
          </div>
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
      </main>
      <Footer />
      <KitScripts />
    </>
  )
}

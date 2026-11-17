import { getMeta } from '@zhen/indexer'
import { Checker } from '@/components/Checker'
import type { Example } from '@/components/Checker'
import { Hero } from '@/components/Hero'
import { Logo } from '@/components/Mark'
import { indexDb } from '@/lib/index-db'

export const dynamic = 'force-dynamic'

// Real cases from the X Layer index.
const EXAMPLES: readonly Example[] = [
  { label: 'A copied circuit', query: '1961.2.323' },
  { label: 'A look-alike processor', query: '0x00586a4c37039acbfc6ac135cadd49367abf390a' },
  { label: 'An original design', query: '30.2.275' },
]

function indexStats(): { processors: number; circuits: number; block: number } {
  const db = indexDb()
  const one = (sql: string) => Number(Object.values(db.prepare(sql).get() as object)[0])
  return {
    processors: one('SELECT COUNT(*) FROM processors'),
    circuits: one('SELECT COUNT(*) FROM circuits WHERE missing IS NULL'),
    block: Number(getMeta(db, 'last_sync_block') ?? 0),
  }
}

export default function Home() {
  const stats = indexStats()
  const fmt = (n: number) => n.toLocaleString('en-US')
  return (
    <>
      <a href="#check" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-field">
        Skip to the check
      </a>
      <header className="mx-auto flex h-[72px] w-full max-w-[1120px] items-center justify-between px-5 sm:px-8">
        <a href="/" aria-label="Zhen home" className="rounded-lg">
          <Logo />
        </a>
        <p className="flex items-center gap-2 font-mono text-[12px] text-sub">
          <span className="relative flex size-2" aria-hidden>
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-hue opacity-50 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2 rounded-full bg-hue" />
          </span>
          <span className="hidden sm:inline">X Layer index ·</span> block {fmt(stats.block)}
        </p>
      </header>

      <main id="check" className="mx-auto flex w-full max-w-[880px] flex-col items-center px-5 pb-24 pt-[7vh] sm:px-8">
        <Hero processors={fmt(stats.processors)} circuits={fmt(stats.circuits)} />
        <div className="mt-10 w-full">
          <Checker examples={EXAMPLES} />
        </div>
      </main>
    </>
  )
}

import { Checker } from '@/components/Checker'
import type { Example } from '@/components/Checker'
import { Hero } from '@/components/Hero'
import { Logo } from '@/components/Mark'
import { Api, Checks, Footer, HowItWorks } from '@/components/Sections'
import { fmt, indexStats } from '@/lib/stats'

export const dynamic = 'force-dynamic'

// Real cases from the X Layer index.
const EXAMPLES: readonly Example[] = [
  { label: 'A copied circuit', query: '1961.2.323' },
  { label: 'A look-alike processor', query: '0x00586a4c37039acbfc6ac135cadd49367abf390a' },
  { label: 'An original design', query: '30.2.275' },
]

const NAV = [
  { href: '#checks', label: 'Checks' },
  { href: '#how', label: 'How it works' },
  { href: '#api', label: 'API' },
]

export default function Home() {
  const s = indexStats()
  return (
    <>
      <a href="#check" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-field">
        Skip to the check
      </a>
      <header className="sticky top-0 z-40 border-b border-transparent backdrop-blur-xl [background:linear-gradient(rgba(8,7,10,0.72),rgba(8,7,10,0.35))]">
        <div className="mx-auto flex h-[68px] w-full max-w-[1120px] items-center justify-between gap-6 px-5 sm:px-8">
          <a href="/" aria-label="Zhen home" className="rounded-lg">
            <Logo />
          </a>
          <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="rounded-full px-3.5 py-2 text-[14px] text-sub transition-colors hover:bg-white/[0.05] hover:text-ink">
                {n.label}
              </a>
            ))}
          </nav>
          <p className="flex items-center gap-2 font-mono text-[12px] text-sub">
            <span className="relative flex size-2" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-hue opacity-50 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-hue" />
            </span>
            <span className="hidden sm:inline">X Layer index ·</span> block {fmt(s.block)}
          </p>
        </div>
      </header>

      <main>
        <section id="check" aria-label="Check a design" className="mx-auto flex min-h-[calc(100dvh-68px)] w-full max-w-[880px] flex-col items-center px-5 pb-20 pt-[8vh] sm:px-8">
          <Hero processors={fmt(s.processors)} circuits={fmt(s.circuits)} />
          <div className="mt-10 w-full">
            <Checker examples={EXAMPLES} />
          </div>
        </section>
        <Checks s={s} />
        <HowItWorks s={s} />
        <Api />
      </main>
      <Footer s={s} />
    </>
  )
}

import type { ReactNode } from 'react'
import { fmt, indexStats } from '@/lib/stats'
import { SideNav } from './SideNav'

function SearchIcon() {
  return (
    <svg className="as__icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="m10.5 10.5 3.25 3.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function Brand() {
  return (
    <a className="as__brand" href="/app">
      <span className="mark" data-mark="arc" aria-hidden="true" />
      Zhen
    </a>
  )
}

/**
 * The app frame: a sidebar with the brand, a search that works from every page, the app's sections and the index
 * status, beside the page. No marketing links: "About Zhen" is the only way back to the landing page. On narrow
 * screens the sidebar becomes a drawer opened by a checkbox, so it works without JavaScript.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const s = indexStats()
  return (
    <div className="as">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <input type="checkbox" id="as-menu" className="as__toggle sr-only" aria-hidden="true" tabIndex={-1} />
      <header className="as__top">
        <Brand />
        <label htmlFor="as-menu" className="as__burger">
          <span className="sr-only">Menu</span>
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </label>
      </header>
      <aside className="as__side" aria-label="App">
        <div className="as__head">
          <Brand />
        </div>
        <form className="as__search" action="/check" method="get" role="search">
          <label htmlFor="as-q" className="sr-only">
            Check a circuit, processor or netlist
          </label>
          <SearchIcon />
          <input id="as-q" name="q" placeholder="Name, address or 0x…#id" autoComplete="off" spellCheck={false} required />
        </form>
        <SideNav />
        <div className="as__status">
          <p className="as__status-h">
            <i aria-hidden="true" />
            Index
          </p>
          <dl>
            <div>
              <dt>Block</dt>
              <dd>{fmt(s.block)}</dd>
            </div>
            <div>
              <dt>Processors</dt>
              <dd>{fmt(s.processors)}</dd>
            </div>
            <div>
              <dt>Circuits</dt>
              <dd>{fmt(s.circuits)}</dd>
            </div>
          </dl>
          <a className="as__about" href="/">
            About Zhen
          </a>
        </div>
      </aside>
      <label htmlFor="as-menu" className="as__scrim" aria-hidden="true" />
      <main id="main" className="as__main vp">
        {children}
        <footer className="as__foot">
          Read from the TapeOut factory and FabX PoD data on X Layer at block {fmt(s.block)}. Not affiliated with TapeOut or FabX.
        </footer>
      </main>
    </div>
  )
}

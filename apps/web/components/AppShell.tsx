import Link from 'next/link'
import { Suspense } from 'react'
import type { ReactNode } from 'react'
import { siteLink, X_HANDLE, X_URL } from '@/lib/hosts'
import { i18n } from '@/lib/i18n'
import { fmt, indexStats } from '@/lib/stats'
import { CheckTransitionBoundary, MainSlot } from './CheckSearch'
import { LangSwitch } from './LangSwitch'
import { MobileTabBar, SideNav } from './SideNav'
import { NavProgress } from './NavProgress'
import { WalletChip } from './WalletChip'

function SearchIcon() {
  return (
    <svg className="as__icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="m10.5 10.5 3.25 3.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function Brand({ href }: { href: string }) {
  return (
    <Link className="as__brand" href={href} prefetch={false}>
      <span className="mark" data-mark="arc" aria-hidden="true" />
      Zhen
    </Link>
  )
}

/**
 * The app frame: a sidebar with the brand, a search that works from every page, the app's sections and the index
 * status, beside the page. No marketing links: "About Zhen" is the only way back to the landing page. On narrow
 * screens the sidebar becomes a drawer opened by a checkbox, so it works without JavaScript.
 */
export async function AppShell({ children }: { children: ReactNode }) {
  const { lang, t, l, here } = await i18n()
  const s = indexStats()
  return (
    <CheckTransitionBoundary>
      <div className="as">
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        <a className="skip-link" href="#main">
          {t('Skip to content', '跳到正文')}
        </a>
        <input type="checkbox" id="as-menu" className="as__toggle sr-only" aria-hidden="true" tabIndex={-1} />
        <header className="as__top">
          <Brand href={l('/app')} />
          <div className="as__top-actions">
            <Link className="as__top-search" href={l('/check')} prefetch={false} aria-label={t('Check a circuit', '检查电路')}>
              <SearchIcon />
              <span>{t('Check', '检查')}</span>
            </Link>
            <WalletChip lang={lang} />
            <LangSwitch lang={lang} here={here} className="as__top-lang" />
            <label htmlFor="as-menu" className="as__burger">
              <span className="sr-only">{t('Menu', '菜单')}</span>
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </label>
          </div>
        </header>
        <aside className="as__side" aria-label={t('App', '应用')}>
          <div className="as__head">
            <Brand href={l('/app')} />
            <WalletChip lang={lang} />
          </div>
          <SideNav lang={lang} />
          <div className="as__status">
            <p>
              {t('Snapshot at block', '快照区块')} <span className="mono">{fmt(s.block)}</span>
            </p>
            <p>{t(`${fmt(s.processors)} processors, ${fmt(s.circuits)} circuits`, `${fmt(s.processors)} 个处理器，${fmt(s.circuits)} 个电路`)}</p>
            <p className="as__links">
              <a href={siteLink(lang, '/docs')}>{t('Zhen docs', 'Zhen 文档')}</a>
              <a href={X_URL} target="_blank" rel="noopener noreferrer" aria-label={t(`Zhen on X (${X_HANDLE})`, `Zhen 的 X 账号（${X_HANDLE}）`)}>
                {X_HANDLE}
              </a>
              <LangSwitch lang={lang} here={here} />
            </p>
          </div>
        </aside>
        <label htmlFor="as-menu" className="as__scrim" aria-hidden="true" />
        <main id="main" className="as__main vp">
          <MainSlot>{children}</MainSlot>
          <footer className="as__foot">
            {t(
              `Read from the TapeOut factory and FabX PoD data on X Layer at block ${fmt(s.block)}. Not affiliated with TapeOut or FabX.`,
              `数据读取自 X Layer 上的 TapeOut 工厂合约和 FabX PoD 数据，区块 ${fmt(s.block)}。与 TapeOut 和 FabX 无关联。`,
            )}
          </footer>
        </main>
        <MobileTabBar lang={lang} />
      </div>
    </CheckTransitionBoundary>
  )
}

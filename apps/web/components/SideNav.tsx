'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { sectionOf, siteLink } from '@/lib/hosts'
import { localize, pick, unprefix } from '@/lib/lang'
import type { Lang } from '@/lib/lang'

interface Item {
  readonly href: string
  readonly label: readonly [string, string]
  /** Paths that count as this section (the item's own page and its detail pages). */
  readonly match: readonly string[]
  readonly external?: boolean
}

const GROUPS: readonly { title: readonly [string, string]; items: readonly Item[] }[] = [
  {
    title: ['Explore', '浏览'],
    items: [
      { href: '/app', label: ['Overview', '概览'], match: ['/app'] },
      { href: '/processors', label: ['Processors', '处理器'], match: ['/processors'] },
      { href: '/pod', label: ['PoD tasks', 'PoD 任务'], match: ['/pod'] },
      { href: '/badges', label: ['Badges', '链上徽章'], match: ['/badges'] },
      { href: '/watch', label: ['Watchlist', '关注提醒'], match: ['/watch'] },
      { href: '/usage', label: ['Usage', '用量证明'], match: ['/usage'] },
    ],
  },
  {
    title: ['Check', '检查'],
    items: [{ href: '/check', label: ['Check a subject', '检查电路或处理器'], match: ['/check', '/c/', '/n/'] }],
  },
  {
    title: ['Open Source', '开源代码'],
    items: [
      { href: '/docs', label: ['Docs & API', '文档与接口'], match: ['/docs'] },
      { href: 'https://github.com/bunnyyxtan/zhen', label: ['GitHub (MIT)', 'GitHub 仓库 (MIT)'], match: [], external: true },
    ],
  },
]

/** On a phone the sidebar is a drawer held open by a checkbox; the shell stays mounted between pages, so close it. */
const closeDrawer = (): void => {
  const box = document.getElementById('as-menu') as HTMLInputElement | null
  if (box) box.checked = false
}

/** The sidebar's sections, with the current one marked. Links swap only the page, so the shell does not reload. */
export function SideNav({ lang }: { lang: Lang }) {
  const t = pick(lang)
  const path = unprefix(usePathname() ?? '')
  const on = (i: Item): boolean => i.match.some((m) => (m.endsWith('/') ? path.startsWith(m) : path === m || path.startsWith(`${m}/`)))
  return (
    <nav className="as__nav" aria-label={t('Sections', '栏目')}>
      {GROUPS.map((g) => (
        <div key={g.title[0]} className="as__group">
          <p className="as__group-h">{t(...g.title)}</p>
          <ul>
            {g.items.map((i) => (
              <li key={i.href}>
                {i.external ? (
                  <a href={i.href} target="_blank" rel="noopener noreferrer" onClick={closeDrawer}>
                    {t(...i.label)}
                  </a>
                ) : sectionOf(i.href) !== 'app' ? (
                  // Docs live on their own subdomain: a full page load there, not an in-app navigation.
                  <a href={siteLink(lang, i.href)} onClick={closeDrawer}>
                    {t(...i.label)}
                  </a>
                ) : (
                  <Link href={localize(lang, i.href)} prefetch={false} onClick={closeDrawer} {...(on(i) ? { 'aria-current': 'page' as const } : {})}>
                    {t(...i.label)}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

interface TabItem extends Item {
  readonly icon: 'overview' | 'processors' | 'check' | 'pod' | 'badges'
}

const TABS: readonly TabItem[] = [
  { href: '/app', label: ['Overview', '概览'], match: ['/app'], icon: 'overview' },
  { href: '/processors', label: ['Processors', '处理器'], match: ['/processors'], icon: 'processors' },
  { href: '/check', label: ['Check', '检查'], match: ['/check', '/c/', '/n/', '/a/'], icon: 'check' },
  { href: '/pod', label: ['PoD', 'PoD 任务'], match: ['/pod'], icon: 'pod' },
  { href: '/badges', label: ['Badges', '徽章'], match: ['/badges'], icon: 'badges' },
]

function TabIcon({ kind }: { kind: TabItem['icon'] }) {
  if (kind === 'overview') {
    return (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
        <rect x="3" y="3" width="5.5" height="5.5" rx="1.2" />
        <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" />
        <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" />
        <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.2" />
      </svg>
    )
  }
  if (kind === 'processors') {
    return (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
        <rect x="5.5" y="5.5" width="9" height="9" rx="1.5" />
        <path d="M8 3v2.5M12 3v2.5M8 14.5V17M12 14.5V17M3 8h2.5M3 12h2.5M14.5 8H17M14.5 12H17" strokeLinecap="round" />
      </svg>
    )
  }
  if (kind === 'check') {
    return (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
        <circle cx="8.75" cy="8.75" r="5.25" />
        <path d="m12.75 12.75 3.75 3.75" strokeLinecap="round" />
      </svg>
    )
  }
  if (kind === 'pod') {
    return (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="M4 15V9.5M10 15V5M16 15v-3.5" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M10 3 16 5.5v4.2c0 3.5-2.5 6.2-6 7.3-3.5-1.1-6-3.8-6-7.3V5.5L10 3Z" strokeLinejoin="round" />
      <path d="m7.5 10 1.75 1.75L12.75 8.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Thumb-zone bottom navigation bar shown on mobile and tablet (<= 1023px). */
export function MobileTabBar({ lang }: { lang: Lang }) {
  const t = pick(lang)
  const path = unprefix(usePathname() ?? '')
  const on = (i: Item): boolean => i.match.some((m) => (m.endsWith('/') ? path.startsWith(m) : path === m || path.startsWith(`${m}/`)))
  return (
    <nav className="as__tabs" aria-label={t('Mobile navigation', '底部导航')}>
      {TABS.map((item) => (
        <Link key={item.href} className="as__tab" href={localize(lang, item.href)} prefetch={false} onClick={closeDrawer} {...(on(item) ? { 'aria-current': 'page' as const } : {})}>
          <TabIcon kind={item.icon} />
          <span>{t(...item.label)}</span>
        </Link>
      ))}
    </nav>
  )
}

'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { localize, pick, unprefix } from '@/lib/lang'
import type { Lang } from '@/lib/lang'

interface Item {
  readonly href: string
  readonly label: readonly [string, string]
  /** Paths that count as this section (the item's own page and its detail pages). */
  readonly match: readonly string[]
}

const GROUPS: readonly { title: readonly [string, string]; items: readonly Item[] }[] = [
  {
    title: ['Explore', '浏览'],
    items: [
      { href: '/app', label: ['Overview', '概览'], match: ['/app'] },
      { href: '/processors', label: ['Processors', '处理器'], match: ['/processors'] },
      { href: '/pod', label: ['PoD tasks', 'PoD 任务'], match: ['/pod'] },
      { href: '/badges', label: ['Badges', '链上徽章'], match: ['/badges'] },
    ],
  },
  {
    title: ['Check', '检查'],
    items: [{ href: '/check', label: ['Check a subject', '检查电路或处理器'], match: ['/check', '/c/', '/n/'] }],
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
                <Link href={localize(lang, i.href)} onClick={closeDrawer} {...(on(i) ? { 'aria-current': 'page' as const } : {})}>
                  {t(...i.label)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

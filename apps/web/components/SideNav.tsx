'use client'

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
      { href: '/p', label: ['Processors', '处理器'], match: ['/p'] },
      { href: '/pod', label: ['PoD tasks', 'PoD 任务'], match: ['/pod'] },
    ],
  },
  {
    title: ['Check', '检查'],
    items: [{ href: '/check', label: ['Check a subject', '检查电路或处理器'], match: ['/check', '/c/', '/n/'] }],
  },
]

/** The sidebar's sections, with the current one marked. */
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
                <a href={localize(lang, i.href)} {...(on(i) ? { 'aria-current': 'page' as const } : {})}>
                  {t(...i.label)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

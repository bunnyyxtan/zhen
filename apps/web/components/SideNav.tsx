'use client'

import { usePathname } from 'next/navigation'

interface Item {
  readonly href: string
  readonly label: string
  /** Paths that count as this section (the item's own page and its detail pages). */
  readonly match: readonly string[]
}

const GROUPS: readonly { title: string; items: readonly Item[] }[] = [
  {
    title: 'Explore',
    items: [
      { href: '/app', label: 'Overview', match: ['/app'] },
      { href: '/p', label: 'Processors', match: ['/p'] },
      { href: '/pod', label: 'PoD tasks', match: ['/pod'] },
    ],
  },
  {
    title: 'Check',
    items: [{ href: '/check', label: 'Check a subject', match: ['/check', '/c/', '/n/'] }],
  },
]

/** The sidebar's sections, with the current one marked. */
export function SideNav() {
  const path = usePathname() ?? ''
  const on = (i: Item): boolean => i.match.some((m) => (m.endsWith('/') ? path.startsWith(m) : path === m || path.startsWith(`${m}/`)))
  return (
    <nav className="as__nav" aria-label="Sections">
      {GROUPS.map((g) => (
        <div key={g.title} className="as__group">
          <p className="as__group-h">{g.title}</p>
          <ul>
            {g.items.map((i) => (
              <li key={i.href}>
                <a href={i.href} {...(on(i) ? { 'aria-current': 'page' as const } : {})}>
                  {i.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

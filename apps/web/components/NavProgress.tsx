'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

const MAX_MS = 20_000

/**
 * Instant feedback for in-app links. A page that is not cached takes a second or more to arrive, so a click sets
 * data-nav on <html> at once: a thin bar runs across the top and the page content dims (app.css). The attribute is
 * cleared when the new path arrives, or after 20 seconds at most.
 */
export function NavProgress() {
  const pathname = usePathname()

  useEffect(() => {
    document.documentElement.removeAttribute('data-nav')
  }, [pathname])

  useEffect(() => {
    let timer = 0
    const onClick = (e: MouseEvent): void => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest('a')
      if (!a || a.target || a.hasAttribute('download')) return
      const u = new URL(a.href, location.href)
      if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return
      document.documentElement.setAttribute('data-nav', '1')
      window.clearTimeout(timer)
      timer = window.setTimeout(() => document.documentElement.removeAttribute('data-nav'), MAX_MS)
    }
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.clearTimeout(timer)
    }
  }, [])

  return <div className="navbar" aria-hidden="true" />
}

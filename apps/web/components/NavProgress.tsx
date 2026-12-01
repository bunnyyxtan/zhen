'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'

const MAX_MS = 20_000

/**
 * Instant feedback for in-app links. A page that is not cached takes a second or more to arrive, so a click sets
 * data-nav on <html> at once: a thin bar runs across the top and the page content dims (app.css). The attribute is
 * cleared when the new path arrives, or after 20 seconds at most.
 */
export function NavProgress() {
  const pathname = usePathname()
  const search = useSearchParams()?.toString() ?? ''

  // The new page (a new path, or the same path with a new query) has arrived.
  useEffect(() => {
    document.documentElement.removeAttribute('data-nav')
  }, [pathname, search])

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
    // A search or any other form that loads a new page gets the same instant feedback as a link.
    const onSubmit = (e: SubmitEvent): void => {
      const form = e.target as HTMLFormElement | null
      if (!form || (form.method || 'get').toLowerCase() !== 'get') return
      // A form the page handles itself (preventDefault, e.g. the inline search) shows its own busy state.
      window.setTimeout(() => {
        if (e.defaultPrevented) return
        document.documentElement.setAttribute('data-nav', '1')
        window.clearTimeout(timer)
        timer = window.setTimeout(() => document.documentElement.removeAttribute('data-nav'), MAX_MS)
      }, 0)
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('submit', onSubmit, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('submit', onSubmit, true)
      window.clearTimeout(timer)
    }
  }, [])

  return <div className="navbar" aria-hidden="true" />
}

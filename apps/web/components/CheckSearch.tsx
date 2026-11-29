'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useState, useTransition } from 'react'
import type { ReactNode } from 'react'
import { localize, pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import { VerdictSkeleton } from './VerdictSkeleton'

const POD_PROCESSOR = '0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6'
const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const HASH = /^0x[0-9a-fA-F]{64}$/

/**
 * Resolves common query shapes directly on the client so we skip the /check?q=... redirect hop
 * whenever possible, and falls back to /check?q=... for other processor indices.
 */
export function resolveCheckHref(raw: string, lang: Lang): { href: string; direct: boolean } | { error: readonly [string, string] } {
  const s = raw.trim()
  if (!s) {
    return {
      error: [
        'Paste a processor address, an address with a circuit id (0x… #1961), or a TapeOut name like 1961.2.323.',
        '请粘贴处理器地址、带电路编号的地址 (0x… #1961)，或 TapeOut 名称，例如 1961.2.323。',
      ],
    }
  }
  const dot = /^(\d{1,10})\.2\.(\d{1,6})$/.exec(s)
  if (dot) {
    const id = Number(dot[1])
    const idx = Number(dot[2])
    if (id >= 1 && idx === 323) {
      return { href: localize(lang, `/c/${POD_PROCESSOR}/${id}`), direct: true }
    }
    return { href: localize(lang, `/check?q=${encodeURIComponent(s)}`), direct: false }
  }
  const circuit = /^(0x[0-9a-fA-F]{40})\s*(?:[#/\s]\s*(\d{1,10}))?$/.exec(s)
  if (circuit) {
    const addr = circuit[1]!.toLowerCase()
    if (circuit[2]) {
      const id = Number(circuit[2])
      if (id >= 1) return { href: localize(lang, `/c/${addr}/${id}`), direct: true }
    } else {
      return { href: localize(lang, `/processors/${addr}`), direct: true }
    }
  }
  if (HASH.test(s)) {
    return { href: localize(lang, `/n/${s.toLowerCase()}`), direct: true }
  }
  return {
    error: [
      'Paste a processor address, an address with a circuit id (0x… #1961), or a TapeOut name like 1961.2.323.',
      '请粘贴处理器地址、带电路编号的地址 (0x… #1961)，或 TapeOut 名称，例如 1961.2.323。',
    ],
  }
}

interface NavContextValue {
  navigateToVerdict: (href: string) => void
  pending: boolean
}

const NavContext = createContext<NavContextValue | null>(null)

/**
 * Provides check navigation to the search boxes and verdict links. router.push runs inside a transition, so
 * `pending` stays true until the final page (after any server redirect) has rendered, and clears itself on its own.
 * The shell stays mounted; only the page area swaps to the skeleton (see MainSlot).
 */
export function CheckTransitionBoundary({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  const navigateToVerdict = useCallback(
    (href: string) => {
      const box = document.getElementById('as-menu') as HTMLInputElement | null
      if (box) box.checked = false
      startTransition(() => {
        router.push(href)
      })
    },
    [router],
  )

  return <NavContext.Provider value={{ navigateToVerdict, pending }}>{children}</NavContext.Provider>
}

/** The page area: shows the verdict skeleton the moment a check starts, then the real page. */
export function MainSlot({ children }: { children: ReactNode }) {
  const ctx = useContext(NavContext)
  return ctx?.pending ? <VerdictSkeleton /> : children
}

/** Link that immediately displays VerdictSkeleton on click instead of waiting on a full document reload. */
export function VerdictLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const ctx = useContext(NavContext)
  return (
    <Link
      href={href}
      prefetch={false}
      className={className}
      onClick={(e) => {
        if (!ctx || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        e.preventDefault()
        ctx.navigateToVerdict(href)
      }}
    >
      {children}
    </Link>
  )
}

/** Example chip on /check: types its value into the box, then runs the check, all in one tap. */
export function ExampleChip({ href, fill, kind, shown }: { href: string; fill: string; kind: string; shown: string }) {
  const ctx = useContext(NavContext)
  return (
    <Link
      href={href}
      prefetch={false}
      onClick={(e) => {
        if (!ctx || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        e.preventDefault()
        const box = document.getElementById('ck3-q') as HTMLInputElement | null
        if (box) {
          // Go through the native setter so React sees a normal input event and shows the value.
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(box, fill)
          box.dispatchEvent(new Event('input', { bubbles: true }))
        }
        ctx.navigateToVerdict(href)
      }}
    >
      <span>{kind}</span>
      <code>{shown}</code>
    </Link>
  )
}

/** Left sidebar search form in AppShell, upgraded with instant client skeleton transition. */
export function SidebarSearchForm({ lang }: { lang: Lang }) {
  const t = pick(lang)
  const ctx = useContext(NavContext)
  const [val, setVal] = useState('')

  return (
    <form
      className="as__search"
      action={localize(lang, '/check')}
      method="get"
      role="search"
      onSubmit={(e) => {
        if (!ctx) return
        const q = val.trim()
        if (!q) return
        e.preventDefault()
        const resolved = resolveCheckHref(q, lang)
        if ('href' in resolved) {
          ctx.navigateToVerdict(resolved.href)
        } else {
          ctx.navigateToVerdict(localize(lang, `/check?q=${encodeURIComponent(q)}`))
        }
      }}
    >
      <label htmlFor="as-q" className="sr-only">
        {t('Check a circuit, processor or netlist', '检查电路、处理器或网表')}
      </label>
      <svg className="as__icon" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="7" cy="7" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="m10.5 10.5 3.25 3.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <input
        id="as-q"
        name="q"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder={t('Name, address or 0x…#id', '名称、地址或 0x…#编号')}
        autoComplete="off"
        spellCheck={false}
        required
      />
    </form>
  )
}

/** Main search form on /check, validating locally in 0 ms and showing VerdictSkeleton immediately on valid submit. */
export function MainCheckForm({ lang, initialQuery, initialError }: { lang: Lang; initialQuery: string; initialError?: string }) {
  const t = pick(lang)
  const ctx = useContext(NavContext)
  const [val, setVal] = useState(initialQuery)
  const [clientError, setClientError] = useState<string | undefined>(undefined)
  const error = clientError ?? initialError

  return (
    <form
      action={localize(lang, '/check')}
      method="get"
      role="search"
      className="ck3__form"
      onSubmit={(e) => {
        if (!ctx) return
        e.preventDefault()
        const resolved = resolveCheckHref(val, lang)
        if ('error' in resolved) {
          setClientError(t(...resolved.error))
          return
        }
        setClientError(undefined)
        ctx.navigateToVerdict(resolved.href)
      }}
    >
      <label htmlFor="ck3-q" className="ck3__label">
        {t('What the seller gave you', '卖家给你的信息')}
      </label>
      <div className="ck3__row">
        <input
          id="ck3-q"
          name="q"
          value={val}
          onChange={(e) => {
            setVal(e.target.value)
            if (clientError) setClientError(undefined)
          }}
          placeholder={t('Name, address or netlist hash', '名称、地址或网表哈希')}
          autoComplete="off"
          spellCheck={false}
          required
          autoFocus={!initialQuery}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'ck3-error' : 'ck3-accepts'}
        />
        <button type="submit" className="btn btn--primary">
          {t('Check', '检查')}
        </button>
      </div>
      {error ? (
        <p id="ck3-error" role="alert" className="ck3__error">
          {error}
        </p>
      ) : null}
    </form>
  )
}

export { ADDRESS }

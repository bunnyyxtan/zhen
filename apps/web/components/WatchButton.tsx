'use client'

import { useEffect, useState } from 'react'
import { pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'

export const WATCHLIST_STORAGE_KEY = 'zhen.watchlist.v1'

export interface WatchEntry {
  readonly target: string
  readonly label: string
  readonly addedAtBlock?: number
  readonly baselineReuses?: number
  readonly baselineBestCost?: number | null
}

export function readWatchlist(): WatchEntry[] {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as WatchEntry[]) : []
  } catch {
    return []
  }
}

export function writeWatchlist(entries: readonly WatchEntry[]): void {
  try {
    window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // Ignore storage quota errors in restricted webviews.
  }
}

interface WatchButtonProps {
  lang: Lang
  target: string
  label: string
  addedAtBlock?: number
  baselineReuses?: number
  baselineBestCost?: number | null
}

/** Saves or removes a circuit, processor, PoD task, or wallet in the browser watchlist. */
export function WatchButton({ lang, target, label, addedAtBlock, baselineReuses, baselineBestCost }: WatchButtonProps) {
  const t = pick(lang)
  const [watched, setWatched] = useState(false)

  useEffect(() => {
    setWatched(readWatchlist().some((e) => e.target.toLowerCase() === target.toLowerCase()))
  }, [target])

  function toggle(): void {
    const list = readWatchlist()
    const key = target.toLowerCase()
    if (list.some((e) => e.target.toLowerCase() === key)) {
      const next = list.filter((e) => e.target.toLowerCase() !== key)
      writeWatchlist(next)
      setWatched(false)
    } else {
      const next = [{ target, label, addedAtBlock, baselineReuses, baselineBestCost }, ...list].slice(0, 20)
      writeWatchlist(next)
      setWatched(true)
    }
  }

  return (
    <button type="button" className={watched ? 'btn btn--primary' : 'btn btn--secondary'} onClick={toggle} aria-pressed={watched}>
      {watched ? t('Watching', '已关注') : t('+ Watch', '+ 关注')}
    </button>
  )
}

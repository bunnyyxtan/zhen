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

  // Watching is a browser-only list; Telegram only gets involved through Get alerts, so nothing here looks like it.
  if (!watched) {
    return (
      <button
        type="button"
        className="btn btn--secondary"
        onClick={toggle}
        aria-label={t('Watch in this browser', '在此浏览器关注')}
        title={t('Saves it in this browser only. Use Get alerts to be notified on Telegram.', '仅保存在此浏览器中。如需 Telegram 通知，请使用“接收提醒”。')}
      >
        {/* Full label where there is room; on a phone just "Watch", the title explains the rest. */}
        <span className="watch-long">{t('Watch in this browser', '在此浏览器关注')}</span>
        <span className="watch-short">{t('Watch', '关注')}</span>
      </button>
    )
  }
  const tip = t('Saved in this browser only. Use Get alerts to be notified on Telegram.', '仅保存在此浏览器中。如需 Telegram 通知，请使用“接收提醒”。')
  return (
    <span className="watch-on" title={tip}>
      <span className="watch-on__label">{t('Watching here', '已在此浏览器关注')}</span>
      <button type="button" className="watch-on__x" onClick={toggle} aria-label={t('Stop watching in this browser', '在此浏览器取消关注')} title={t('Stop watching', '取消关注')}>
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
        </svg>
      </button>
      <span className="sr-only">{tip}</span>
    </span>
  )
}

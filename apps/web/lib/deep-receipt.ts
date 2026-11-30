'use client'

import { useSyncExternalStore } from 'react'

/** What a paid deep check returned that is worth keeping on the page. */
export interface DeepReceiptData {
  readonly at: number
  readonly liveHeadBlock?: number
  readonly currentHolder?: string | null
  readonly signer?: string
  readonly signature?: string
  readonly txHash?: string
}

const PREFIX = 'zhen.deep.'
const listeners = new Set<() => void>()
const memory = new Map<string, DeepReceiptData>()

/** The last receipt for this verdict: in memory first, then this browser's storage. */
function read(key: string): DeepReceiptData | null {
  const hit = memory.get(key)
  if (hit) return hit
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DeepReceiptData
    memory.set(key, parsed)
    return parsed
  } catch {
    return null
  }
}

export function saveDeepReceipt(key: string, data: DeepReceiptData): void {
  memory.set(key, data)
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(data))
  } catch {
    // Storage can be blocked; the receipt then lasts until the tab closes.
  }
  for (const l of listeners) l()
}

const subscribe = (cb: () => void): (() => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/** Server render and first client render see null, so the page never differs between them. */
export function useDeepReceipt(key: string): DeepReceiptData | null {
  return useSyncExternalStore(subscribe, () => read(key), () => null)
}

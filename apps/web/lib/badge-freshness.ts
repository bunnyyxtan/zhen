import 'server-only'
import type { Level, Subject } from '@zhen/indexer'
import { publicCheck } from './public-verdict'

const RANK: Record<Level, number> = { clear: 0, caution: 1, danger: 2 }

/** Today's public level for a subject in the snapshot, or undefined when it is not indexed. */
export function currentLevel(subject: Subject): Level | undefined {
  try {
    return publicCheck(subject).level
  } catch {
    return undefined
  }
}

/** A badge is stale when today's verdict is worse than the level it was recorded at. */
export function badgeFreshness(badgeLevel: 'clear' | 'caution', current: Level | undefined): 'fresh' | 'stale' | 'unknown' {
  if (current === undefined) return 'unknown'
  return RANK[current] > RANK[badgeLevel] ? 'stale' : 'fresh'
}

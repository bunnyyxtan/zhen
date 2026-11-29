import 'server-only'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { computeSiteStats, getMeta } from '@zhen/indexer'
import type { IndexStats, ProvenanceCounts } from '@zhen/indexer'
import { indexDb } from './index-db'

export type { IndexStats, ProvenanceCounts }

/**
 * The precomputed numbers (data/stats.json, written by scripts/write-site-json.mjs right after each snapshot), used only
 * when they belong to the snapshot being served. A missing or stale file falls back to computing them from the database.
 */
function precomputed(block: number): IndexStats | undefined {
  try {
    const stats = JSON.parse(readFileSync(join(process.cwd(), 'data', 'stats.json'), 'utf8')) as IndexStats
    return stats.block === block ? stats : undefined
  } catch {
    return undefined
  }
}

/** Headline numbers for the site, read from the snapshot (cached per process; the snapshot is immutable). */
let cached: IndexStats | undefined

export function indexStats(): IndexStats {
  if (cached) return cached
  const db = indexDb()
  cached = precomputed(Number(getMeta(db, 'last_sync_block') ?? 0)) ?? computeSiteStats(db)
  return cached
}

export const fmt = (n: number): string => n.toLocaleString('en-US')

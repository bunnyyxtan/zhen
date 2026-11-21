import 'server-only'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'

let db: DatabaseSync | undefined

/** Read-only handle to the index snapshot (apps/web/data/zhen.db, written by `zhen-index snapshot`). */
export function indexDb(): DatabaseSync {
  db ??= new DatabaseSync(process.env.ZHEN_DB ?? join(process.cwd(), 'data', 'zhen.db'), { readOnly: true })
  return db
}

/**
 * Caches a snapshot query per process, keyed by its arguments. The snapshot is read-only and replaced only by a new
 * deploy, so a result never goes stale. Only for queries whose arguments come from a small fixed set, not user input.
 */
export function cachedQuery<A extends readonly (string | number)[], R>(run: (...args: A) => R): (...args: A) => R {
  const hits = new Map<string, R>()
  return (...args) => {
    const key = args.join('\u0000')
    if (!hits.has(key)) hits.set(key, run(...args))
    return hits.get(key) as R
  }
}

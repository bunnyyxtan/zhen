import 'server-only'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'

let db: DatabaseSync | undefined

/** Read-only handle to the index snapshot (apps/web/data/zhen.db, written by `zhen-index snapshot`). */
export function indexDb(): DatabaseSync {
  db ??= new DatabaseSync(process.env.ZHEN_DB ?? join(process.cwd(), 'data', 'zhen.db'), { readOnly: true })
  return db
}

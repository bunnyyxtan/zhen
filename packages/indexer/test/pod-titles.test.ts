import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { POD_TITLES_EN } from '../../../apps/web/lib/pod-titles.js'

const SNAPSHOT_PATH = fileURLToPath(new URL('../../../apps/web/data/zhen.db', import.meta.url))

describe('English PoD task titles', () => {
  it('has a title for every rankable task in the committed snapshot', () => {
    const db = new DatabaseSync(SNAPSHOT_PATH, { readOnly: true })
    try {
      const names = db.prepare('SELECT name FROM pod_tasks WHERE degenerate = 0').all() as { name: string | null }[]
      expect(names.length).toBeGreaterThan(0)
      const missing = names.map((r) => (r.name ?? '').split(' ')[0] ?? '').filter((code) => !POD_TITLES_EN[code])
      expect(missing).toEqual([])
    } finally {
      db.close()
    }
  })
})

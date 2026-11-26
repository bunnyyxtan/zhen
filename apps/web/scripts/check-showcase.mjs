// Guards the website's pinned cases against a refreshed index. The page labels these cases ("A copied circuit",
// "A look-alike processor", "No public copy") and lib/showcase.ts reads specific findings from them, so a refresh
// that changes their verdicts must fail here instead of shipping a false label or a 500.
// Usage: node apps/web/scripts/check-showcase.mjs <snapshot.db>
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { check } from '@zhen/indexer'

const path = process.argv[2] ?? 'apps/web/data/zhen.db'
const db = new DatabaseSync(path, { readOnly: true })
const POD = '0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6'
const byIdx = (idx) => db.prepare('SELECT address FROM processors WHERE idx = ?').get(idx).address
const codes = (subject) => check(db, subject).findings.map((f) => f.code)

const pinned = [
  ['1961.2.323 (hero, duplicate of #1648)', { kind: 'circuit', processor: POD, id: 1961 }, ['DUPLICATE', 'OFFICIAL_PROCESSOR']],
  ['1648.2.323 (origin of #1961 group)', { kind: 'circuit', processor: POD, id: 1648 }, ['ORIGIN', 'OFFICIAL_PROCESSOR']],
  ['80.2.323 (origin + PoD task 13 leader)', { kind: 'circuit', processor: POD, id: 80 }, ['ORIGIN', 'POD_LEADER', 'OFFICIAL_PROCESSOR']],
  ['1.2.2 (common template)', { kind: 'circuit', processor: byIdx(2), id: 1 }, ['COMMON_TEMPLATE']],
  ['look-alike processor chip (impersonator)', { kind: 'processor', address: '0x00586a4c37039acbfc6ac135cadd49367abf390a' }, ['IMPERSONATES_KNOWN']],
  ['30.2.275 (origin chip)', { kind: 'circuit', processor: byIdx(275), id: 30 }, ['ORIGIN']],
  ['58.2.80 (twins panel)', { kind: 'circuit', processor: byIdx(80), id: 58 }, ['SAME_FUNCTION']],
]
for (const [name, subject, expected] of pinned) {
  const got = codes(subject)
  for (const code of expected) assert.ok(got.includes(code), `${name}: expected ${code}, got ${got.join(', ')}`)
  console.log(`ok  ${name}`)
}
const rank = db.prepare('SELECT COUNT(*) AS n FROM pod_designs WHERE task_id = 48 AND passes = 1').get().n
assert.ok(rank >= 1, 'rank panel: no passing designs for GC-048')
console.log('ok  GC-048 rank panel has designs')

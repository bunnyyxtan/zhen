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
  ['1056.2.323 (hero, true optimized PoD duplicate of #363)', { kind: 'circuit', processor: POD, id: 1056 }, ['DUPLICATE', 'POD_NOT_BEST', 'OFFICIAL_PROCESSOR'], 'caution'],
  ['363.2.323 (origin of #1056 group)', { kind: 'circuit', processor: POD, id: 363 }, ['ORIGIN', 'POD_NOT_BEST', 'OFFICIAL_PROCESSOR'], 'caution'],
  ['1961.2.323 (GC-048 reference-cost baseline)', { kind: 'circuit', processor: POD, id: 1961 }, ['REFERENCE_DESIGN', 'POD_REFERENCE_COST', 'OFFICIAL_PROCESSOR'], 'clear'],
  ['80.2.323 (origin + PoD task 13 leader)', { kind: 'circuit', processor: POD, id: 80 }, ['ORIGIN', 'POD_LEADER', 'OFFICIAL_PROCESSOR'], 'clear'],
  ['48.2.265 (common template)', { kind: 'circuit', processor: byIdx(265), id: 48 }, ['COMMON_TEMPLATE'], 'clear'],
  ['look-alike processor chip (impersonator)', { kind: 'processor', address: '0x00586a4c37039acbfc6ac135cadd49367abf390a' }, ['IMPERSONATES_KNOWN'], 'danger'],
  ['30.2.275 (origin chip)', { kind: 'circuit', processor: byIdx(275), id: 30 }, ['ORIGIN'], 'clear'],
  ['2.2.243 (twins panel: same logic, two different wallets)', { kind: 'circuit', processor: byIdx(243), id: 2 }, ['SAME_FUNCTION'], 'caution'],
]
for (const [name, subject, expected, expectedLevel] of pinned) {
  const v = check(db, subject)
  const got = v.findings.map((f) => f.code)
  for (const code of expected) assert.ok(got.includes(code), `${name}: expected ${code}, got ${got.join(', ')}`)
  assert.equal(v.level, expectedLevel, `${name}: expected level ${expectedLevel}, got ${v.level}`)
  console.log(`ok  ${name}`)
}
const rank = db.prepare('SELECT COUNT(*) AS n FROM pod_designs WHERE task_id = 48 AND passes = 1').get().n
assert.ok(rank >= 1, 'rank panel: no passing designs for GC-048')
console.log('ok  GC-048 rank panel has designs')

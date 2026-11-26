// Real X Layer circuit proofs against the committed snapshot so any developer or judge can verify Zhen's verdicts.
import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { POD_PROCESSOR, check } from '../src/index.js'

const SNAPSHOT = fileURLToPath(new URL('../../../apps/web/data/zhen.db', import.meta.url))

describe.skipIf(!existsSync(SNAPSHOT))('real X Layer snapshot provenance proofs', () => {
  it('traces 1961.2.323 (FAB-Genisis #1961) back to its origin #1648', () => {
    const db = new DatabaseSync(SNAPSHOT, { readOnly: true })
    const v = check(db, { kind: 'circuit', processor: POD_PROCESSOR, id: 1961 })
    const dup = v.findings.find((f) => f.code === 'DUPLICATE')
    expect(dup).toBeDefined()
    expect(dup!.data.originId).toBe(1648)
    expect(v.level).toBe('caution')
    db.close()
  })

  it('certifies 1648.2.323 (FAB-Genisis #1648) as the origin of its netlist', () => {
    const db = new DatabaseSync(SNAPSHOT, { readOnly: true })
    const v = check(db, { kind: 'circuit', processor: POD_PROCESSOR, id: 1648 })
    const origin = v.findings.find((f) => f.code === 'ORIGIN')
    expect(origin).toBeDefined()
    expect(Number(origin!.data.reuseCount)).toBeGreaterThanOrEqual(1500)
    expect(origin!.data.template).toBe(false)
    db.close()
  })

  it('certifies 80.2.323 (FAB-Genisis #80) as origin and PoD leader for task 13', () => {
    const db = new DatabaseSync(SNAPSHOT, { readOnly: true })
    const v = check(db, { kind: 'circuit', processor: POD_PROCESSOR, id: 80 })
    expect(v.findings.some((f) => f.code === 'ORIGIN')).toBe(true)
    const leader = v.findings.find((f) => f.code === 'POD_LEADER')
    expect(leader).toBeDefined()
    expect(leader!.data.taskId).toBe(13)
    expect(v.level).toBe('clear')
    db.close()
  })

  it('classifies shared starter circuit 1.2.2 (Xehemoth #1) calmly as COMMON_TEMPLATE', () => {
    const db = new DatabaseSync(SNAPSHOT, { readOnly: true })
    const proc = db.prepare('SELECT address FROM processors WHERE idx = 2').get() as { address: string }
    const v = check(db, { kind: 'circuit', processor: proc.address, id: 1 })
    const tpl = v.findings.find((f) => f.code === 'COMMON_TEMPLATE')
    expect(tpl).toBeDefined()
    expect(Number(tpl!.data.totalWallets)).toBeGreaterThanOrEqual(100)
    expect(v.level).toBe('clear')
    db.close()
  })

  it('flags impersonator processor 0x00586a4c37039acbfc6ac135cadd49367abf390a as danger', () => {
    const db = new DatabaseSync(SNAPSHOT, { readOnly: true })
    const v = check(db, { kind: 'processor', address: '0x00586a4c37039acbfc6ac135cadd49367abf390a' })
    expect(v.findings.some((f) => f.code === 'IMPERSONATES_KNOWN')).toBe(true)
    expect(v.level).toBe('danger')
    db.close()
  })

  it('reserves danger strictly for IMPERSONATES_KNOWN across processors and sampled circuits', () => {
    const db = new DatabaseSync(SNAPSHOT, { readOnly: true })
    const procs = db.prepare('SELECT address FROM processors').all() as { address: string }[]
    for (const p of procs) {
      const v = check(db, { kind: 'processor', address: p.address })
      if (v.level === 'danger') {
        expect(v.findings.some((f) => f.code === 'IMPERSONATES_KNOWN')).toBe(true)
      }
    }
    const sample = db.prepare('SELECT processor, id FROM circuits WHERE missing IS NULL AND id % 50 = 1').all() as {
      processor: string
      id: number
    }[]
    for (const c of sample) {
      const v = check(db, { kind: 'circuit', processor: c.processor, id: c.id })
      if (v.level === 'danger') {
        expect(v.findings.some((f) => f.code === 'IMPERSONATES_KNOWN')).toBe(true)
      }
    }
    db.close()
  }, 60_000)
})

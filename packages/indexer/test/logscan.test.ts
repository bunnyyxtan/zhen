import { describe, expect, it } from 'vitest'
import { applyHolders, openDb } from '../src/index.js'

describe('applyHolders', () => {
  it('moves a holder only on transfers after the block the owner was read at', () => {
    const db = openDb(':memory:')
    const P = '0x00000000000000000000000000000000000000a1'
    const put = db.prepare('INSERT INTO circuits(processor, id, owner, indexed_block) VALUES (?, ?, ?, ?)')
    put.run(P, 1, '0xread', 100) // older transfer only: keep the owner read at block 100
    put.run(P, 2, '0xread', 100) // newer transfer: take it
    const tr = db.prepare('INSERT INTO transfers VALUES (?, ?, ?, ?, ?, ?, ?)')
    tr.run(P, 1, '0xa', '0xstale', 50, '0x01', 0)
    tr.run(P, 2, '0xa', '0xstale', 50, '0x02', 0)
    tr.run(P, 2, '0xread', '0xnew', 150, '0x03', 0)

    expect(applyHolders(db)).toBe(1)
    const owners = db.prepare('SELECT id, owner FROM circuits ORDER BY id').all().map((r) => ({ ...r }))
    expect(owners).toEqual([
      { id: 1, owner: '0xread' },
      { id: 2, owner: '0xnew' },
    ])
  })
})

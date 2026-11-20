import 'server-only'
import type { Subject } from '@zhen/indexer'
import { indexDb } from './index-db'

const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const HASH = /^0x[0-9a-fA-F]{64}$/

/** Parse ?name= | ?processor=&id= | ?processor= | ?netlistId=&fpHash=&cost= into a Subject, or an error message. */
export function parseSubject(q: URLSearchParams): Subject | string {
  const name = q.get('name')
  if (name) {
    // TapeOut circuit name on X Layer: <circuit id>.2.<processor index> (TapeKit, area code 2).
    const m = /^(\d{1,10})\.2\.(\d{1,6})$/.exec(name)
    if (!m) return 'name must look like 1961.2.323 (circuit id . 2 . processor index)'
    const row = indexDb().prepare('SELECT address FROM processors WHERE idx = ?').get(Number(m[2])) as { address: string } | undefined
    if (!row) return `no processor with index ${m[2]}`
    return { kind: 'circuit', processor: row.address, id: Number(m[1]) }
  }
  // The index stores lowercase hex; a checksummed or mixed-case paste must find the same row.
  const processor = q.get('processor')?.toLowerCase() ?? null
  const netlistId = q.get('netlistId')?.toLowerCase() ?? null
  if (processor) {
    if (!ADDRESS.test(processor)) return 'processor must be a 0x-prefixed 20-byte address'
    const id = q.get('id')
    if (id === null) return { kind: 'processor', address: processor }
    if (!/^\d{1,10}$/.test(id) || Number(id) < 1) return 'id must be a positive circuit id'
    return { kind: 'circuit', processor, id: Number(id) }
  }
  if (netlistId) {
    if (!HASH.test(netlistId)) return 'netlistId must be a 32-byte hex hash'
    const fpHash = q.get('fpHash')?.toLowerCase() ?? null
    if (fpHash !== null && !HASH.test(fpHash)) return 'fpHash must be a 32-byte hex hash'
    const cost = q.get('cost')
    if (cost !== null && !/^\d{1,15}$/.test(cost)) return 'cost must be a non-negative integer'
    return { kind: 'netlist', netlistId, ...(fpHash ? { fpHash } : {}), ...(cost ? { cost: Number(cost) } : {}) }
  }
  return 'give name, processor (and optionally id) or netlistId'
}

/**
 * What a buyer types into the check box: a TapeOut name (1961.2.323), a processor address, an address with a circuit
 * id (0x… #1961, 0x…/1961 or 0x… 1961) or a netlist hash. Returns a Subject or a message saying what is accepted.
 */
export function parseQuery(raw: string): Subject | string {
  const s = raw.trim()
  const accepted = 'Paste a processor address, an address with a circuit id (0x… #1961), or a TapeOut name like 1961.2.323.'
  if (!s) return accepted
  if (/^\d{1,10}\.2\.\d{1,6}$/.test(s)) return parseSubject(new URLSearchParams({ name: s }))
  const circuit = /^(0x[0-9a-fA-F]{40})\s*(?:[#/\s]\s*(\d{1,10}))?$/.exec(s)
  if (circuit) return parseSubject(new URLSearchParams(circuit[2] ? { processor: circuit[1]!, id: circuit[2] } : { processor: circuit[1]! }))
  if (HASH.test(s)) return parseSubject(new URLSearchParams({ netlistId: s }))
  return accepted
}

export const isAddress =(s: unknown): s is `0x${string}` => typeof s === 'string' && ADDRESS.test(s)

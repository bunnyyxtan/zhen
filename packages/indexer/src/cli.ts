#!/usr/bin/env node
// zhen-index sync | stats | taper <processor> <id>
// Options: --db <path> (default data/zhen.db), --rpc <url> (default ZHEN_RPC or rpc.xlayer.tech),
//          --only <addr,addr>, --no-fabx

import { mkdirSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { firstTaper } from './attribution.js'
import { getMeta, openDb } from './db.js'
import { JsonRpc } from './rpc.js'
import { sync } from './sync.js'
import { TapeOutReader } from './tapeout.js'
import { check } from './verdict.js'
import type { Subject } from './verdict.js'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    db: { type: 'string', default: 'data/zhen.db' },
    rpc: { type: 'string', default: process.env.ZHEN_RPC ?? 'https://rpc.xlayer.tech' },
    only: { type: 'string' },
    'no-fabx': { type: 'boolean', default: false },
  },
})

const log = (m: string): void => {
  process.stderr.write(`[${new Date().toISOString().slice(11, 19)}] ${m}\n`)
}

async function main(): Promise<void> {
  const [command, ...args] = positionals
  mkdirSync(dirname(values.db), { recursive: true })
  const db = openDb(values.db)
  const rpc = new JsonRpc({ url: values.rpc })
  const head = (): Promise<number> => rpc.call<string>('eth_blockNumber', []).then((h) => Number(BigInt(h)))

  if (command === 'sync') {
    const reader = new TapeOutReader(rpc, await head())
    const only = values.only?.split(',').map((a) => a.trim().toLowerCase())
    const report = await sync({ db, reader, log, ...(only ? { only } : {}), fabx: !values['no-fabx'] })
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else if (command === 'stats') {
    const one = (sql: string): unknown => Object.values(db.prepare(sql).get() as object)[0]
    const stats = {
      lastSyncBlock: getMeta(db, 'last_sync_block') ?? null,
      podBlock: getMeta(db, 'pod_block') ?? null,
      processors: one('SELECT COUNT(*) FROM processors'),
      processorsFullySynced: one('SELECT COUNT(*) FROM processors WHERE synced_id >= next_id - 1'),
      circuits: one('SELECT COUNT(*) FROM circuits WHERE missing IS NULL'),
      missingCircuits: one('SELECT COUNT(*) FROM circuits WHERE missing IS NOT NULL'),
      uniqueNetlists: one('SELECT COUNT(*) FROM netlists'),
      circuitsInDuplicateGroups: one(
        'SELECT COALESCE(SUM(n), 0) FROM (SELECT COUNT(*) AS n FROM circuits WHERE netlist_id IS NOT NULL GROUP BY netlist_id HAVING n > 1)',
      ),
      netlistsWithRef: one('SELECT COUNT(*) FROM netlists WHERE has_ref = 1'),
      fingerprints: db.prepare('SELECT fp_kind AS kind, COUNT(*) AS n FROM netlists GROUP BY fp_kind').all(),
      nameCloneGroups: one(
        "SELECT COUNT(*) FROM (SELECT name_norm FROM processors WHERE name_norm IS NOT NULL AND name_norm <> '' GROUP BY name_norm HAVING COUNT(*) > 1)",
      ),
      podCircuits: one('SELECT COUNT(*) FROM pod_circuits'),
    }
    process.stdout.write(`${JSON.stringify(stats, null, 2)}\n`)
  } else if (command === 'taper') {
    const [processor, id] = args
    if (!processor || !id) throw new Error('usage: zhen-index taper <processor> <id>')
    const t = await firstTaper(db, rpc, processor, Number(id), await head())
    process.stdout.write(`${JSON.stringify(t ?? null, null, 2)}\n`)
  } else if (command === 'snapshot') {
    // Read-only copy for the web app: compacted, rollback journal (not WAL), so it opens from read-only storage.
    const [out] = args
    if (!out) throw new Error('usage: zhen-index snapshot <out.db>')
    mkdirSync(dirname(out), { recursive: true })
    rmSync(out, { force: true })
    db.prepare('VACUUM INTO ?').run(out)
    const copy = new DatabaseSync(out)
    copy.exec('PRAGMA journal_mode = DELETE')
    copy.close()
    process.stdout.write(`snapshot written: ${out}\n`)
  } else if (command === 'verdict') {
    // verdict <processor> [id]  |  verdict netlist <netlistId> [fpHash] [cost]
    const [a, b, c, d] = args
    if (!a) throw new Error('usage: zhen-index verdict <processor> [id] | verdict netlist <netlistId> [fpHash] [cost]')
    const subject: Subject =
      a === 'netlist'
        ? { kind: 'netlist', netlistId: b ?? '', ...(c ? { fpHash: c } : {}), ...(d ? { cost: Number(d) } : {}) }
        : b
          ? { kind: 'circuit', processor: a, id: Number(b) }
          : { kind: 'processor', address: a }
    process.stdout.write(`${JSON.stringify(check(db, subject), null, 2)}\n`)
  } else {
    throw new Error('usage: zhen-index <sync|stats|taper|verdict> [--db path] [--rpc url] [--only a,b] [--no-fabx]')
  }
  db.close()
}

main().catch((e: unknown) => {
  log(e instanceof Error ? (e.stack ?? e.message) : String(e))
  process.exitCode = 1
})

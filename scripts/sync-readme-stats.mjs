#!/usr/bin/env node
// Updates the snapshot block and headline counts inside zhen/README.md directly from apps/web/data/zhen.db.
import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../', import.meta.url)
const dbPath = process.argv[2] ?? fileURLToPath(new URL('apps/web/data/zhen.db', ROOT))
const readmePath = fileURLToPath(new URL('README.md', ROOT))

const db = new DatabaseSync(dbPath, { readOnly: true })
const one = (sql) => Number(Object.values(db.prepare(sql).get())[0] ?? 0)
const block = one("SELECT value FROM meta WHERE key = 'last_sync_block'")
const processors = one('SELECT COUNT(*) FROM processors')
const circuits = one('SELECT COUNT(*) FROM circuits WHERE missing IS NULL')
const netlists = one('SELECT COUNT(*) FROM netlists')
db.close()

const fmt = (n) => n.toLocaleString('en-US')
const line = `Out of **${fmt(circuits)}** taped-out circuits across **${fmt(processors)}** processors on X Layer (as of block **${fmt(block)}**), **${fmt(netlists)}** are distinct designs. Some repeats are PoD reference baselines or starter templates; others are duplicates of earlier Proof-of-Design (PoD) submissions or circuits with tie-loss risk:`

const src = readFileSync(readmePath, 'utf8')
const next = src.replace(/^Out of \*\*[\d,]+\*\* taped-out circuits across \*\*[\d,]+\*\* processors on X Layer.*$/m, line)
if (next === src) {
  console.log('README.md already up to date')
} else {
  writeFileSync(readmePath, next)
  console.log(`Synced README.md -> block ${fmt(block)}, ${fmt(processors)} processors, ${fmt(circuits)} circuits, ${fmt(netlists)} netlists`)
}

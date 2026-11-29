#!/usr/bin/env node
// Precomputes the site's headline numbers from apps/web/data/zhen.db into apps/web/data/stats.json, so a page view
// reads one small file instead of scanning every circuit. Run right after the snapshot (npm run refresh does).
import { writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { computeSiteStats } from '../packages/indexer/dist/index.js'

const dbPath = process.argv[2] ?? fileURLToPath(new URL('../apps/web/data/zhen.db', import.meta.url))
const outPath = process.argv[3] ?? fileURLToPath(new URL('../apps/web/data/stats.json', import.meta.url))

const db = new DatabaseSync(dbPath, { readOnly: true })
const stats = computeSiteStats(db)
db.close()
writeFileSync(outPath, `${JSON.stringify(stats)}\n`)
console.log(`Wrote ${outPath} for block ${stats.block.toLocaleString('en-US')} (${stats.circuits.toLocaleString('en-US')} circuits)`)

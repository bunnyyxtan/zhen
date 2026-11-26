#!/usr/bin/env node
// Validates zhen/deweb/index.html as a zero-dependency single-file DeWEB payload and prints its SHA-256 for TapeKit SiteRegistry.
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = resolve(HERE, 'index.html')
const PUBLIC_COPY = resolve(HERE, '../apps/web/public/deweb/index.html')

const html = readFileSync(SRC)
const text = html.toString('utf8')

// Must have zero external scripts or stylesheets so TapeKit DeWEB byte-verification passes offline.
if (/<script[^>]+src=/i.test(text) || /<link[^>]+rel=["']stylesheet["']/i.test(text)) {
  throw new Error('deweb/index.html must not reference external scripts or stylesheets')
}

mkdirSync(dirname(PUBLIC_COPY), { recursive: true })
copyFileSync(SRC, PUBLIC_COPY)

const sha256 = createHash('sha256').update(html).digest('hex')
console.log('DeWEB payload   ', SRC)
console.log('Public web copy ', PUBLIC_COPY)
console.log('Byte length     ', html.length, 'bytes')
console.log('SHA-256         ', `0x${sha256}`)
console.log('SiteRegistry    ', '0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6 (X Layer 196)')

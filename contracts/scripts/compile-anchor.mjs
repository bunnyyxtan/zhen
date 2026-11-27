#!/usr/bin/env node
// Compiles ZhenAnchor with the pinned solc (npm "solc", 0.8.28) using the same settings as hardhat.config.ts and the
// same source layout as the ZhenRegistry build (project/ + npm/@openzeppelin/...), and writes everything the deploy
// page and Sourcify need to contracts/anchor/zhen-anchor-build.json: the standard-json input, the ABI and the bytecode.
// Run: node contracts/scripts/compile-anchor.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const solc = require('solc')

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const OUT = resolve(ROOT, 'anchor/zhen-anchor-build.json')
const OZ_DIR = dirname(require.resolve('@openzeppelin/contracts/package.json'))
const OZ_VERSION = JSON.parse(readFileSync(resolve(OZ_DIR, 'package.json'), 'utf8')).version
const OZ_PREFIX = `npm/@openzeppelin/contracts@${OZ_VERSION}/`
const PROJECT_FILE = 'project/contracts/ZhenAnchor.sol'

// Sources, with LF endings so the hash does not depend on the checkout's line-ending setting.
const lf = (s) => s.replace(/\r\n/g, '\n')
const sources = { [PROJECT_FILE]: { content: lf(readFileSync(resolve(ROOT, 'contracts/ZhenAnchor.sol'), 'utf8')) } }

// Follow imports: `@openzeppelin/contracts/x` and relative paths inside OpenZeppelin.
function add(path) {
  const content = lf(readFileSync(resolve(OZ_DIR, path), 'utf8'))
  const key = OZ_PREFIX + path
  if (sources[key]) return
  sources[key] = { content }
  for (const m of content.matchAll(/import\s+(?:\{[^}]*\}\s+from\s+)?["']([^"']+)["']/g)) {
    const target = m[1].startsWith('.') ? resolve(dirname(resolve(OZ_DIR, path)), m[1]).slice(OZ_DIR.length + 1).replaceAll('\\', '/') : m[1].replace('@openzeppelin/contracts/', '')
    add(target)
  }
}
for (const m of sources[PROJECT_FILE].content.matchAll(/import\s+(?:\{[^}]*\}\s+from\s+)?["']@openzeppelin\/contracts\/([^"']+)["']/g)) add(m[1])

const input = {
  language: 'Solidity',
  sources,
  settings: {
    evmVersion: 'cancun',
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'metadata'] } },
    remappings: [`project/:@openzeppelin/contracts/=${OZ_PREFIX}`],
  },
}

const out = JSON.parse(solc.compile(JSON.stringify(input)))
const errors = (out.errors ?? []).filter((e) => e.severity === 'error')
for (const e of out.errors ?? []) process.stderr.write(`${e.severity}: ${e.formattedMessage}\n`)
if (errors.length) process.exit(1)

const c = out.contracts[PROJECT_FILE].ZhenAnchor
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(
  OUT,
  `${JSON.stringify(
    {
      contractIdentifier: `${PROJECT_FILE}:ZhenAnchor`,
      compilerVersion: solc.version().replace('.Emscripten.clang', ''),
      standardJsonInput: input,
      abi: c.abi,
      bytecode: `0x${c.evm.bytecode.object}`,
      deployedBytecode: `0x${c.evm.deployedBytecode.object}`,
    },
    null,
    2,
  )}\n`,
)
process.stdout.write(`compiled ZhenAnchor with solc ${solc.version()}\nbytecode ${c.evm.bytecode.object.length / 2} bytes\nwrote ${OUT}\n`)

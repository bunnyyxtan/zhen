#!/usr/bin/env node
// Creates the dedicated anchorer wallet. Run by the owner, on their own machine:
//
//   node contracts/scripts/new-anchorer.mjs [--copy]
//
// The private key goes only into contracts/.env.anchorer (gitignored, created with owner-only permissions, never
// overwritten) and is NEVER printed. The script prints the wallet's address, which is all anyone else needs.
// --copy puts the key on your clipboard (not shown) so you can paste it as the GitHub secret ZHEN_ANCHORER_KEY.
// Clear the clipboard afterwards (and Windows clipboard history: Win+V) once you have pasted it.
import { existsSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'

const FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../.env.anchorer')

if (existsSync(FILE)) {
  console.error(`Refusing to overwrite ${FILE}. Move it away first if you really want a new wallet.`)
  process.exit(1)
}

const key = generatePrivateKey()
const account = privateKeyToAccount(key)
writeFileSync(FILE, `ZHEN_ANCHORER_KEY=${key}\n`, { flag: 'wx', mode: 0o600 })

console.log(`Anchorer address: ${account.address}`)
console.log(`The private key is saved only in ${FILE} (gitignored) and was not printed.`)

if (process.argv.includes('--copy')) {
  const cmd = process.platform === 'win32' ? ['clip'] : process.platform === 'darwin' ? ['pbcopy'] : ['xclip', '-selection', 'clipboard']
  const r = spawnSync(cmd[0], cmd.slice(1), { input: key })
  console.log(r.status === 0 ? 'The key is on your clipboard. Paste it as the GitHub secret value, then clear the clipboard.' : 'Could not use the clipboard. Open the file above and copy the value after "ZHEN_ANCHORER_KEY=".')
}

console.log('\nNext:')
console.log('1. Send about 0.01 OKB to the address above on X Layer (196).')
console.log('2. From the OWNER wallet, call setAnchorer with that address (deploy page, step 3).')
console.log('3. Add the GitHub secret ZHEN_ANCHORER_KEY (repository Settings > Secrets and variables > Actions).')

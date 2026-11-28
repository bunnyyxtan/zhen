#!/usr/bin/env node
// Anchors the current snapshot's Merkle root on ZhenAnchor (X Layer). Run by refresh.yml right after each refresh,
// before the snapshot is committed, so the root is on-chain before the site serves it.
//
//   node scripts/anchor-root.mjs [--db apps/web/data/zhen.db] [--dry-run] [--as 0xAddress]
//
// Env: ZHEN_ANCHOR_ADDRESS  the ZhenAnchor contract (public)
//      ZHEN_ANCHORER_KEY    private key of the dedicated anchorer wallet (GitHub secret; never logged, never an owner key)
//      ZHEN_RPC             X Layer RPC (default https://rpc.xlayer.tech)
//
// --dry-run simulates the transaction and sends nothing. With --as it simulates from that address and needs no key.
// Without ZHEN_ANCHORER_KEY (and not a dry run) it skips quietly, so the refresh works before the secret is added.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { createPublicClient, createWalletClient, defineChain, formatEther, http, parseAbi, parseEther } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { planAnchor } from '../packages/indexer/dist/index.js'

const { values } = parseArgs({
  options: { db: { type: 'string', default: 'apps/web/data/zhen.db' }, 'dry-run': { type: 'boolean', default: false }, as: { type: 'string' } },
})

const ABI = parseAbi([
  'function anchor(bytes32 root, uint64 snapshotBlock)',
  'function anchorer() view returns (address)',
  'function latestBlock() view returns (uint64)',
  'function rootAt(uint64 snapshotBlock) view returns (bytes32)',
])
const ZERO_ROOT = `0x${'00'.repeat(32)}`
const LOW_BALANCE = parseEther('0.002')
const EXPLORER = 'https://web3.okx.com/explorer/x-layer'

const note = (msg) => process.stdout.write(`${process.env.GITHUB_ACTIONS ? '::notice::' : ''}${msg}\n`)
const warn = (msg) => process.stdout.write(`${process.env.GITHUB_ACTIONS ? '::warning::' : 'WARN '}${msg}\n`)
const summary = (md) => {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`)
}
function fail(msg) {
  process.stdout.write(`${process.env.GITHUB_ACTIONS ? '::error::' : 'FAIL '}${msg}\n`)
  summary(`**Anchoring failed:** ${msg}`)
  process.exit(1)
}

const address = process.env.ZHEN_ANCHOR_ADDRESS?.trim()
if (!/^0x[0-9a-fA-F]{40}$/.test(address ?? '')) fail('ZHEN_ANCHOR_ADDRESS is not set to a ZhenAnchor address.')

const key = process.env.ZHEN_ANCHORER_KEY?.trim()
const dry = values['dry-run']
if (!dry && !key) {
  note('ZHEN_ANCHORER_KEY is not set: skipping anchoring. Add the secret to anchor automatically.')
  summary('Anchoring skipped: `ZHEN_ANCHORER_KEY` is not set.')
  process.exit(0)
}
if (key && !/^0x[0-9a-fA-F]{64}$/.test(key)) fail('ZHEN_ANCHORER_KEY is not a 32-byte hex private key.') // never echo the value

const account = key ? privateKeyToAccount(key) : undefined
const me = account?.address ?? values.as
if (!me || !/^0x[0-9a-fA-F]{40}$/.test(me)) fail('Dry run without a key needs --as <address>.')

const db = new DatabaseSync(resolve(values.db), { readOnly: true })
const meta = (k) => db.prepare('SELECT value FROM meta WHERE key = ?').get(k)?.value
const root = meta('merkle_root') ?? ''
const snapshotBlock = Number(meta('merkle_block') ?? 0)
db.close()

const rpcUrl = process.env.ZHEN_RPC ?? 'https://rpc.xlayer.tech'
const chain = defineChain({ id: 196, name: 'X Layer', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: { default: { http: [rpcUrl] } } })
const transport = http(rpcUrl, { timeout: 15_000, retryCount: 3, retryDelay: 1500 })
const pub = createPublicClient({ chain, transport })

const [anchorer, latestBlock, onChainRoot, headBlock, balanceWei] = await Promise.all([
  pub.readContract({ address, abi: ABI, functionName: 'anchorer' }),
  pub.readContract({ address, abi: ABI, functionName: 'latestBlock' }),
  pub.readContract({ address, abi: ABI, functionName: 'rootAt', args: [BigInt(snapshotBlock || 0)] }),
  pub.getBlockNumber(),
  pub.getBalance({ address: me }),
])

const plan = planAnchor({
  root,
  snapshotBlock,
  me,
  lowBalanceWei: LOW_BALANCE,
  chain: {
    anchorer,
    latestBlock: Number(latestBlock),
    rootAtSnapshot: onChainRoot === ZERO_ROOT ? undefined : onChainRoot,
    headBlock: Number(headBlock),
    balanceWei,
  },
})
note(`Snapshot block ${snapshotBlock}, root ${root.slice(0, 12)}…; wallet ${me} holds ${formatEther(balanceWei)} OKB.`)
for (const w of plan.warnings) warn(w)

if (plan.action === 'skip') {
  if (plan.fail) fail(plan.reason)
  note(plan.reason)
  summary(`Anchoring: ${plan.reason}`)
  process.exit(0)
}

const request = { address, abi: ABI, functionName: 'anchor', args: [root, BigInt(snapshotBlock)], account: account ?? me }
const sim = await pub.simulateContract(request).catch((e) => fail(`The transaction would revert: ${e.shortMessage ?? e.message}`))
const gas = await pub.estimateContractGas(request)
const gasPrice = await pub.getGasPrice()
note(`Estimated cost ${formatEther(gas * gasPrice)} OKB (gas ${gas} x ${gasPrice} wei).`)
if (dry) {
  note('Dry run: nothing was sent.')
  process.exit(0)
}

const wallet = createWalletClient({ account, chain, transport })
let hash
for (let attempt = 1; attempt <= 3 && !hash; attempt++) {
  try {
    hash = await wallet.writeContract(sim.request)
  } catch (e) {
    const msg = e.shortMessage ?? e.message
    if (/revert|nonce too low|insufficient funds|not the anchorer/i.test(msg) || attempt === 3) fail(`Sending failed: ${msg}`)
    warn(`Send attempt ${attempt} failed (${msg}); retrying.`)
    await new Promise((r) => setTimeout(r, 3000 * attempt))
  }
}
const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 }).catch((e) => fail(`Sent ${hash} but no receipt: ${e.shortMessage ?? e.message}`))
if (receipt.status !== 'success') fail(`Anchor transaction ${hash} reverted.`)
note(`Anchored block ${snapshotBlock} in block ${receipt.blockNumber}: ${EXPLORER}/tx/${hash}`)
// Keep the public anchor history (shown on /status) next to the snapshot: one row per root posted.
const historyFile = join(dirname(resolve(values.db)), 'anchors.json')
const history = existsSync(historyFile) ? JSON.parse(readFileSync(historyFile, 'utf8')) : []
const stamp = await pub.getBlock({ blockNumber: receipt.blockNumber }).catch(() => undefined)
history.unshift({ snapshotBlock: Number(snapshotBlock), root, txHash: hash, blockNumber: Number(receipt.blockNumber), time: stamp ? Number(stamp.timestamp) : null })
writeFileSync(historyFile, `${JSON.stringify(history.filter((a, i) => history.findIndex((b) => b.txHash === a.txHash) === i), null, 2)}
`)
summary(`Anchored snapshot block **${snapshotBlock}** (root \`${root}\`) in [${hash.slice(0, 12)}…](${EXPLORER}/tx/${hash}).`)

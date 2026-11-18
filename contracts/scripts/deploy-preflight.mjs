// Preflight for the mainnet deploy. Reads contracts/.env, checks every value, prints the deployer ADDRESS (never
// the key), its OKB balance and the chain id, then writes ignition/parameters.json (gitignored).
// Usage (from contracts/): node scripts/deploy-preflight.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { getAddress, isAddress, parseEther, formatEther } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]),
)

const problems = []
const key = env.XLAYER_DEPLOYER_KEY ?? ''
const keyOk = /^0x[0-9a-fA-F]{64}$/.test(key)
if (!keyOk) problems.push('XLAYER_DEPLOYER_KEY must be 0x followed by 64 hex characters')
for (const k of ['ZHEN_OWNER', 'ZHEN_SIGNER']) if (!isAddress(env[k] ?? '', { strict: true })) problems.push(`${k} is not a valid address`)
let feeWei
try {
  feeWei = parseEther(env.ZHEN_FEE_OKB ?? '')
} catch {
  problems.push('ZHEN_FEE_OKB is not a number')
}
if (!(env.XLAYER_RPC_URL ?? '').startsWith('https://')) problems.push('XLAYER_RPC_URL must be an https URL')
if (problems.length) {
  console.log('NOT READY:\n- ' + problems.join('\n- '))
  process.exit(1)
}

const deployer = privateKeyToAccount(key).address
const owner = getAddress(env.ZHEN_OWNER)
const signer = getAddress(env.ZHEN_SIGNER)
if (signer === deployer) console.log('WARNING: the signer is the deployer wallet; use a separate wallet whose key only the server holds')

async function rpc(method, params = []) {
  const res = await fetch(env.XLAYER_RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  const j = await res.json()
  if (j.error) throw new Error(`${method}: ${j.error.message}`)
  return j.result
}

const chainId = Number(await rpc('eth_chainId'))
const balance = BigInt(await rpc('eth_getBalance', [deployer, 'latest']))
const gasPrice = BigInt(await rpc('eth_gasPrice'))
const worstCost = gasPrice * 3_000_000n

writeFileSync(
  new URL('../ignition/parameters.json', import.meta.url),
  JSON.stringify({ ZhenRegistryModule: { owner, signer, fee: `${feeWei}n` } }, null, 2) + '\n',
)

console.log(`chain id      ${chainId}${chainId === 196 ? ' (X Layer mainnet)' : '  <-- NOT X Layer mainnet'}`)
console.log(`deployer      ${deployer}`)
console.log(`balance       ${formatEther(balance)} OKB`)
console.log(`gas price     ${Number(gasPrice) / 1e9} gwei, deploy at most ~${formatEther(worstCost)} OKB`)
console.log(`owner         ${owner}`)
console.log(`signer        ${signer}`)
console.log(`fee           ${formatEther(feeWei)} OKB (${feeWei} wei)`)
console.log(chainId === 196 && balance > worstCost ? 'READY' : 'NOT READY: wrong chain or balance too low')

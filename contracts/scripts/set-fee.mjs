// Changes ZhenRegistry's badge fee. Only the owner can, so this signs with XLAYER_DEPLOYER_KEY from contracts/.env.
// Dry run by default: it prints the owner, the current fee and the new one, and sends nothing.
// Usage (from contracts/):
//   node --env-file=.env scripts/set-fee.mjs 0            dry run: set the fee to 0 OKB (badges free)
//   node --env-file=.env scripts/set-fee.mjs 0 --send     send the transaction
import { createPublicClient, createWalletClient, defineChain, formatEther, http, parseAbi, parseEther } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

const REGISTRY = '0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819'
const [okb, flag] = process.argv.slice(2)
if (!/^\d+(\.\d{1,18})?$/.test(okb ?? '')) throw new Error('usage: node --env-file=.env scripts/set-fee.mjs <fee in OKB> [--send]')
const next = parseEther(okb)

const xlayer = defineChain({ id: 196, name: 'X Layer', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: { default: { http: [process.env.XLAYER_RPC_URL || 'https://rpc.xlayer.tech'] } } })
const abi = parseAbi(['function owner() view returns (address)', 'function fee() view returns (uint256)', 'function setFee(uint256 next)'])
const reader = createPublicClient({ chain: xlayer, transport: http() })

const key = process.env.XLAYER_DEPLOYER_KEY
if (!/^0x[0-9a-fA-F]{64}$/.test(key ?? '')) throw new Error('XLAYER_DEPLOYER_KEY is missing from contracts/.env (run with --env-file=.env)')
const account = privateKeyToAccount(key)
const owner = await reader.readContract({ address: REGISTRY, abi, functionName: 'owner' })
const current = await reader.readContract({ address: REGISTRY, abi, functionName: 'fee' })

console.log('registry ', REGISTRY)
console.log('owner    ', owner)
console.log('signer   ', account.address)
console.log('fee now  ', formatEther(current), 'OKB')
console.log('fee next ', formatEther(next), 'OKB')
if (owner.toLowerCase() !== account.address.toLowerCase()) throw new Error('this key is not the registry owner; nothing sent')
if (current === next) {
  console.log('already set; nothing to send')
  process.exit(0)
}
if (flag !== '--send') {
  console.log('dry run: nothing sent. Add --send to send it.')
  process.exit(0)
}

const wallet = createWalletClient({ account, chain: xlayer, transport: http() })
const hash = await wallet.writeContract({ address: REGISTRY, abi, functionName: 'setFee', args: [next] })
console.log('sent     ', hash)
const receipt = await reader.waitForTransactionReceipt({ hash })
console.log('status   ', receipt.status, 'at block', receipt.blockNumber)
console.log('fee read ', formatEther(await reader.readContract({ address: REGISTRY, abi, functionName: 'fee' })), 'OKB')

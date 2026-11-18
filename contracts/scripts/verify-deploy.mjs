// Reads a deployed ZhenRegistry on X Layer and prints its owner, signer, fee and code size.
// Usage (from contracts/): node scripts/verify-deploy.mjs <registry address>
import { createPublicClient, defineChain, formatEther, http, parseAbi } from 'viem'

const address = process.argv[2]
if (!/^0x[0-9a-fA-F]{40}$/.test(address ?? '')) throw new Error('usage: node scripts/verify-deploy.mjs <registry address>')
const xlayer = defineChain({ id: 196, name: 'X Layer', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: { default: { http: ['https://rpc.xlayer.tech'] } } })
const client = createPublicClient({ chain: xlayer, transport: http() })
const abi = parseAbi([
  'function owner() view returns (address)',
  'function signer() view returns (address)',
  'function fee() view returns (uint256)',
  'function HOLDER_CALL_GAS() view returns (uint256)',
  'function circuitSubject(address,uint256) pure returns (bytes32)',
])
const read = (functionName, args = []) => client.readContract({ address, abi, functionName, args })
const code = await client.getCode({ address })
console.log('code bytes     ', code ? (code.length - 2) / 2 : 0)
console.log('owner          ', await read('owner'))
console.log('signer         ', await read('signer'))
console.log('fee            ', formatEther(await read('fee')), 'OKB')
console.log('holder gas     ', await read('HOLDER_CALL_GAS'))
console.log('subject #1961  ', await read('circuitSubject', ['0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6', 1961n]))

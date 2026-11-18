// Pure EIP-712 pieces for ZhenRegistry badges. No server-only imports, so the contract tests can load this
// exact module and prove that what the API signs is what the contract recovers.
import { encodeAbiParameters, keccak256, pad } from 'viem'
import type { Address, Hex, LocalAccount } from 'viem'

/** Subject kinds and levels, matching ZhenRegistry's constants. */
export const KIND = { circuit: 1, netlist: 2, processor: 3 } as const
export const LEVEL = { clear: 0, caution: 1, danger: 2 } as const

/** Field order and types exactly as ZhenRegistry.VERDICT_TYPEHASH. */
export const VERDICT_TYPES = {
  Verdict: [
    { name: 'subject', type: 'bytes32' },
    { name: 'kind', type: 'uint8' },
    { name: 'verdictHash', type: 'bytes32' },
    { name: 'level', type: 'uint8' },
    { name: 'checkedAtBlock', type: 'uint64' },
    { name: 'seller', type: 'address' },
    { name: 'nonce', type: 'uint256' },
    { name: 'deadline', type: 'uint64' },
  ],
} as const

export interface BadgeVerdict {
  subject: Hex
  kind: number
  verdictHash: Hex
  level: number
  checkedAtBlock: bigint
  seller: Address
  nonce: bigint
  deadline: bigint
}

export interface RegistryDomain {
  name: 'ZhenRegistry'
  version: '1'
  chainId: number
  verifyingContract: Address
}

export function registryDomain(chainId: number, verifyingContract: Address): RegistryDomain {
  return { name: 'ZhenRegistry', version: '1', chainId, verifyingContract }
}

/** keccak256(abi.encode(KIND_CIRCUIT, processor, id)), as ZhenRegistry.circuitSubject. */
export function circuitSubject(processor: Address, id: bigint | number): Hex {
  return keccak256(encodeAbiParameters([{ type: 'uint8' }, { type: 'address' }, { type: 'uint256' }], [KIND.circuit, processor, BigInt(id)]))
}

/** bytes32(uint256(uint160(processor))), the processor subject the contract documents. */
export function processorSubject(processor: Address): Hex {
  return pad(processor, { size: 32 })
}

export function signVerdict(account: LocalAccount, domain: RegistryDomain, verdict: BadgeVerdict): Promise<Hex> {
  return account.signTypedData({ domain, types: VERDICT_TYPES, primaryType: 'Verdict', message: verdict })
}

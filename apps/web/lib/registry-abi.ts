// ZhenRegistry pieces shared by the server (reading badges) and the browser (recording one). No server-only imports.
import { parseAbi } from 'viem'
import type { Address, Hex } from 'viem'

/** The registry on X Layer (contracts/DEPLOY.md). ZHEN_REGISTRY_ADDRESS overrides it on the server. */
export const REGISTRY_ADDRESS: Address = '0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819'
export const XLAYER_EXPLORER = 'https://www.okx.com/web3/explorer/xlayer'
/**
 * Zhen's X Layer Builder Code (public, from the OKX developer portal). Appended to badge transactions as an ERC-8021
 * suffix so X Layer credits the activity to Zhen; the contract ignores it. Empty: no suffix.
 */
export const BUILDER_CODE = 'kdh49g9t0gohczft'

export const REGISTRY_ABI = parseAbi([
  'struct Verdict { bytes32 subject; uint8 kind; bytes32 verdictHash; uint8 level; uint64 checkedAtBlock; address seller; uint256 nonce; uint64 deadline; }',
  'struct Badge { bytes32 verdictHash; address seller; uint64 checkedAtBlock; uint64 issuedAtBlock; uint8 kind; uint8 level; bool revoked; address processor; uint256 id; }',
  'function attest(Verdict v, bytes signature, address processor, uint256 id) payable',
  'function fee() view returns (uint256)',
  'function badgeOf(bytes32 subject) view returns (Badge)',
  'function isVerified(bytes32 subject) view returns (bool)',
  // The contract's errors, so a simulated attest names why it would fail before the wallet is asked to send it.
  'error WrongFee(uint256 sent, uint256 required)',
  'error NotSeller()',
  'error Expired()',
  'error NonceUsed()',
  'error BadSignature()',
  'error DangerNotBadged()',
  'error UnknownKind()',
  'error SubjectRevoked()',
  'error StaleVerdict()',
  'error FutureBlock()',
  'error SubjectMismatch()',
  'error NotHolder()',
])

/** What POST /api/v1/badge/sign returns on success. Big numbers come as decimal strings. */
export interface SignResponse {
  ok: true
  chainId: number
  registry: Address
  verdict: {
    subject: Hex
    kind: number
    verdictHash: Hex
    level: number
    checkedAtBlock: string
    seller: Address
    nonce: string
    deadline: string
  }
  signature: Hex
  attest: { processor: Address; id: string }
}

/** The arguments of ZhenRegistry.attest, from the sign API's answer. */
export function attestArgs(r: SignResponse) {
  const v = r.verdict
  return [
    {
      subject: v.subject,
      kind: v.kind,
      verdictHash: v.verdictHash,
      level: v.level,
      checkedAtBlock: BigInt(v.checkedAtBlock),
      seller: v.seller,
      nonce: BigInt(v.nonce),
      deadline: BigInt(v.deadline),
    },
    r.signature,
    r.attest.processor,
    BigInt(r.attest.id),
  ] as const
}

/** A badge as a page shows it. Block numbers as numbers: they fit easily. */
export interface BadgeView {
  seller: string
  checkedAtBlock: number
  issuedAtBlock: number
  level: 'clear' | 'caution'
  revoked: boolean
  /** Unrevoked and, for a circuit, still held by the wallet that recorded it. */
  active: boolean
}

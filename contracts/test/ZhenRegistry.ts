import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { network } from 'hardhat'
import { encodeAbiParameters, keccak256, parseEther, zeroAddress } from 'viem'
import type { Address, Hex } from 'viem'

const FEE = parseEther('0.01')
const { viem } = await network.create()
const [owner, zhenSigner, seller, stranger, newSigner] = await viem.getWalletClients()
const publicClient = await viem.getPublicClient()
const chainId = await publicClient.getChainId()

interface Verdict {
  subject: Hex
  kind: number
  verdictHash: Hex
  level: number
  checkedAtBlock: bigint
  seller: Address
  nonce: bigint
  deadline: bigint
}

const TYPES = {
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

let PROCESSOR: Address
const circuitSubject = (processor: Address, id: bigint): Hex =>
  keccak256(encodeAbiParameters([{ type: 'uint8' }, { type: 'address' }, { type: 'uint256' }], [1, processor, id]))

async function deploy() {
  return viem.deployContract('ZhenRegistry', [owner!.account.address, zhenSigner!.account.address, FEE])
}

/** attest arguments for circuit `id` on the mock processor (the verdict's subject must match). */
const at = (v: Verdict, sig: Hex, id = 1648n) => [v, sig, PROCESSOR, id] as const

type Registry = Awaited<ReturnType<typeof deploy>>

async function sign(registry: Registry, v: Verdict, by = zhenSigner!): Promise<Hex> {
  return by.signTypedData({
    domain: { name: 'ZhenRegistry', version: '1', chainId, verifyingContract: registry.address },
    types: TYPES,
    primaryType: 'Verdict',
    message: v,
  })
}

async function verdict(overrides: Partial<Verdict> = {}): Promise<Verdict> {
  const now = (await publicClient.getBlock()).timestamp
  return {
    subject: circuitSubject(PROCESSOR, 1648n),
    kind: 1,
    verdictHash: keccak256('0x1234'),
    level: 1,
    checkedAtBlock: 1n,
    seller: seller!.account.address,
    nonce: 1n,
    deadline: now + 3600n,
    ...overrides,
  }
}

const asSeller = (registry: Registry) => viem.getContractAt('ZhenRegistry', registry.address, { client: { wallet: seller! } })

describe('ZhenRegistry', () => {
  let registry: Registry
  let processor: Awaited<ReturnType<typeof viem.deployContract<'MockProcessor'>>>
  beforeEach(async () => {
    registry = await deploy()
    processor = await viem.deployContract('MockProcessor')
    PROCESSOR = processor.address
    for (const id of [1648n, 7n, 1961n]) await processor.write.setOwner([id, seller!.account.address])
  })

  it('matches the off-chain circuit subject', async () => {
    assert.equal(await registry.read.circuitSubject([PROCESSOR, 1648n]), circuitSubject(PROCESSOR, 1648n))
  })

  it('records a badge for a signed verdict paid by its seller', async () => {
    const v = await verdict()
    const sig = await sign(registry, v)
    const r = await asSeller(registry)
    await viem.assertions.emitWithArgs(r.write.attest(at(v, sig), { value: FEE }), registry, 'Attested', [
      v.subject,
      v.seller,
      v.kind,
      v.level,
      v.verdictHash,
      v.checkedAtBlock,
    ])
    const badge = await registry.read.badgeOf([v.subject])
    assert.equal(badge.verdictHash, v.verdictHash)
    assert.equal(badge.seller.toLowerCase(), v.seller.toLowerCase())
    assert.equal(badge.level, 1)
    assert.equal(await registry.read.isVerified([v.subject]), true)
    assert.equal(await publicClient.getBalance({ address: registry.address }), FEE)
  })

  it('rejects the wrong fee', async () => {
    const v = await verdict()
    const r = await asSeller(registry)
    await viem.assertions.revertWithCustomErrorWithArgs(r.write.attest(at(v, await sign(registry, v)), { value: FEE - 1n }), registry, 'WrongFee', [FEE - 1n, FEE])
  })

  it('rejects a verdict submitted by someone other than its seller', async () => {
    const v = await verdict()
    const sig = await sign(registry, v)
    const r = await viem.getContractAt('ZhenRegistry', registry.address, { client: { wallet: stranger! } })
    await viem.assertions.revertWithCustomError(r.write.attest(at(v, sig), { value: FEE }), registry, 'NotSeller')
  })

  it('rejects a replayed nonce', async () => {
    const v = await verdict()
    const sig = await sign(registry, v)
    const r = await asSeller(registry)
    await r.write.attest(at(v, sig), { value: FEE })
    await viem.assertions.revertWithCustomError(r.write.attest(at(v, sig), { value: FEE }), registry, 'NonceUsed')
  })

  it('rejects an expired verdict', async () => {
    const v = await verdict({ deadline: 1n })
    const r = await asSeller(registry)
    await viem.assertions.revertWithCustomError(r.write.attest(at(v, await sign(registry, v)), { value: FEE }), registry, 'Expired')
  })

  it('rejects a signature from anyone but the Zhen signer, or over different fields', async () => {
    const v = await verdict()
    const r = await asSeller(registry)
    await viem.assertions.revertWithCustomError(r.write.attest(at(v, await sign(registry, v, stranger)), { value: FEE }), registry, 'BadSignature')
    const tampered = { ...v, level: 0 }
    await viem.assertions.revertWithCustomError(r.write.attest(at(tampered, await sign(registry, v)), { value: FEE }), registry, 'BadSignature')
  })

  it('never badges a danger verdict or an unknown kind', async () => {
    const r = await asSeller(registry)
    const danger = await verdict({ level: 2 })
    await viem.assertions.revertWithCustomError(r.write.attest(at(danger, await sign(registry, danger)), { value: FEE }), registry, 'DangerNotBadged')
    const odd = await verdict({ kind: 9 })
    await viem.assertions.revertWithCustomError(r.write.attest(at(odd, await sign(registry, odd)), { value: FEE }), registry, 'UnknownKind')
  })

  it('lets the same seller replace a badge only with a strictly newer check', async () => {
    const r = await asSeller(registry)
    const first = await verdict({ checkedAtBlock: 2n })
    await r.write.attest(at(first, await sign(registry, first)), { value: FEE })
    const older = await verdict({ checkedAtBlock: 1n, nonce: 2n, level: 0 })
    await viem.assertions.revertWithCustomError(r.write.attest(at(older, await sign(registry, older)), { value: FEE }), registry, 'StaleVerdict')
    const same = await verdict({ checkedAtBlock: 2n, nonce: 3n, level: 0 })
    await viem.assertions.revertWithCustomError(r.write.attest(at(same, await sign(registry, same)), { value: FEE }), registry, 'StaleVerdict')
    const newer = await verdict({ checkedAtBlock: 3n, nonce: 4n, level: 0 })
    await r.write.attest(at(newer, await sign(registry, newer)), { value: FEE })
    assert.equal((await registry.read.badgeOf([newer.subject])).level, 0)
  })

  it('refuses a circuit badge from someone who no longer holds it (sold after signing)', async () => {
    const v = await verdict()
    const sig = await sign(registry, v)
    await processor.write.setOwner([1648n, stranger!.account.address])
    const r = await asSeller(registry)
    await viem.assertions.revertWithCustomError(r.write.attest(at(v, sig), { value: FEE }), registry, 'NotHolder')
  })

  it('drops a badge on sale and lets the buyer badge at the same block', async () => {
    const r = await asSeller(registry)
    const v = await verdict({ checkedAtBlock: 2n })
    await r.write.attest(at(v, await sign(registry, v)), { value: FEE })
    assert.equal(await registry.read.isVerified([v.subject]), true)

    await processor.write.setOwner([1648n, stranger!.account.address])
    assert.equal(await registry.read.isVerified([v.subject]), false)

    const buyer = await viem.getContractAt('ZhenRegistry', registry.address, { client: { wallet: stranger! } })
    const theirs = await verdict({ checkedAtBlock: 2n, seller: stranger!.account.address })
    await buyer.write.attest(at(theirs, await sign(registry, theirs)), { value: FEE })
    assert.equal((await registry.read.badgeOf([v.subject])).seller.toLowerCase(), stranger!.account.address.toLowerCase())
    assert.equal(await registry.read.isVerified([v.subject]), true)

    const older = await verdict({ checkedAtBlock: 1n, seller: stranger!.account.address, nonce: 9n })
    await viem.assertions.revertWithCustomError(buyer.write.attest(at(older, await sign(registry, older)), { value: FEE }), registry, 'StaleVerdict')
  })

  it('binds a circuit badge to the processor and id it names, and other kinds to none', async () => {
    const r = await asSeller(registry)
    const v = await verdict()
    await viem.assertions.revertWithCustomError(r.write.attest(at(v, await sign(registry, v), 7n), { value: FEE }), registry, 'SubjectMismatch')
    const proc = await verdict({ kind: 3, subject: `0x${'0'.repeat(24)}${PROCESSOR.slice(2)}` as Hex })
    const psig = await sign(registry, proc)
    await viem.assertions.revertWithCustomError(r.write.attest(at(proc, psig, 1n), { value: FEE }), registry, 'SubjectMismatch')
    await r.write.attest([proc, psig, zeroAddress, 0n], { value: FEE })
    assert.equal(await registry.read.isVerified([proc.subject]), true)
  })

  it('keeps a revoked badge revoked and rejects future blocks', async () => {
    const r = await asSeller(registry)
    const v = await verdict()
    await r.write.attest(at(v, await sign(registry, v)), { value: FEE })
    await registry.write.revoke([v.subject, 'copied after the check'])
    const again = await verdict({ checkedAtBlock: 2n, nonce: 2n })
    await viem.assertions.revertWithCustomError(r.write.attest(at(again, await sign(registry, again)), { value: FEE }), registry, 'SubjectRevoked')
    const future = await verdict({ subject: circuitSubject(PROCESSOR, 7n), checkedAtBlock: 10n ** 12n, nonce: 3n })
    await viem.assertions.revertWithCustomError(r.write.attest(at(future, await sign(registry, future), 7n), { value: FEE }), registry, 'FutureBlock')
  })

  it('cannot renounce ownership', async () => {
    await viem.assertions.revertWithCustomError(registry.write.renounceOwnership(), registry, 'RenounceDisabled')
  })

  it('lets only the owner revoke, rotate the signer, set the fee and withdraw', async () => {
    const v = await verdict()
    const r = await asSeller(registry)
    await r.write.attest(at(v, await sign(registry, v)), { value: FEE })

    await viem.assertions.revertWithCustomError(r.write.revoke([v.subject, 'test']), registry, 'OwnableUnauthorizedAccount')
    await registry.write.revoke([v.subject, 'copied after the check'])
    assert.equal(await registry.read.isVerified([v.subject]), false)
    await viem.assertions.revertWithCustomError(registry.write.revoke([v.subject, 'again']), registry, 'NothingToRevoke')

    await registry.write.setSigner([newSigner!.account.address])
    const next = await verdict({ subject: circuitSubject(PROCESSOR, 1961n), nonce: 2n })
    await viem.assertions.revertWithCustomError(r.write.attest(at(next, await sign(registry, next), 1961n), { value: FEE }), registry, 'BadSignature')
    await r.write.attest(at(next, await sign(registry, next, newSigner), 1961n), { value: FEE })
    await viem.assertions.revertWithCustomError(registry.write.setSigner([zeroAddress]), registry, 'ZeroAddress')

    await registry.write.setFee([0n])
    assert.equal(await registry.read.fee(), 0n)

    const before = await publicClient.getBalance({ address: stranger!.account.address })
    await registry.write.withdraw([stranger!.account.address])
    assert.equal(await publicClient.getBalance({ address: stranger!.account.address }), before + 2n * FEE)
    await viem.assertions.revertWithCustomError(r.write.withdraw([seller!.account.address]), registry, 'OwnableUnauthorizedAccount')
  })
})

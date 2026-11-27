import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { network } from 'hardhat'
import { keccak256, zeroAddress, zeroHash } from 'viem'

const { viem } = await network.create()
const [owner, anchorer, stranger, nextAnchorer] = await viem.getWalletClients()
const publicClient = await viem.getPublicClient()

const ROOT_A = keccak256('0x01')
const ROOT_B = keccak256('0x02')

async function deploy() {
  return viem.deployContract('ZhenAnchor', [owner!.account.address, anchorer!.account.address])
}
type Anchor = Awaited<ReturnType<typeof deploy>>
const as = (a: Anchor, wallet: typeof owner) => viem.getContractAt('ZhenAnchor', a.address, { client: { wallet: wallet! } })

describe('ZhenAnchor', () => {
  let a: Anchor
  let head: bigint
  beforeEach(async () => {
    a = await deploy()
    head = await publicClient.getBlockNumber()
  })

  it('starts empty with the given owner and anchorer', async () => {
    assert.equal((await a.read.owner()).toLowerCase(), owner!.account.address.toLowerCase())
    assert.equal((await a.read.anchorer()).toLowerCase(), anchorer!.account.address.toLowerCase())
    assert.equal(await a.read.latestRoot(), zeroHash)
    assert.equal(await a.read.anchorCount(), 0n)
  })

  it('records a root for a snapshot block and emits Anchored', async () => {
    const c = await as(a, anchorer)
    await viem.assertions.emitWithArgs(c.write.anchor([ROOT_A, head]), a, 'Anchored', [ROOT_A, head, anchorer!.account.address])
    assert.equal(await a.read.rootAt([head]), ROOT_A)
    assert.equal(await a.read.latestRoot(), ROOT_A)
    assert.equal(await a.read.latestBlock(), head)
    assert.equal(await a.read.anchorCount(), 1n)
  })

  it('rejects everyone but the anchorer, the owner included', async () => {
    for (const w of [stranger, owner]) {
      await viem.assertions.revertWithCustomError((await as(a, w)).write.anchor([ROOT_A, head]), a, 'NotAnchorer')
    }
  })

  it('rejects a zero root, block zero, a future block and any block that does not increase', async () => {
    const c = await as(a, anchorer)
    await viem.assertions.revertWithCustomError(c.write.anchor([zeroHash, head]), a, 'ZeroRoot')
    await viem.assertions.revertWithCustomError(c.write.anchor([ROOT_A, 0n]), a, 'BadBlock')
    await viem.assertions.revertWithCustomError(c.write.anchor([ROOT_A, head + 1000n]), a, 'BadBlock')
    await c.write.anchor([ROOT_A, head])
    await viem.assertions.revertWithCustomError(c.write.anchor([ROOT_B, head]), a, 'BadBlock')
    await viem.assertions.revertWithCustomError(c.write.anchor([ROOT_B, head - 1n]), a, 'BadBlock')
    assert.equal(await a.read.rootAt([head]), ROOT_A, 'a past root is never rewritten')
  })

  it('keeps every earlier root when a later one is anchored', async () => {
    const c = await as(a, anchorer)
    await c.write.anchor([ROOT_A, head])
    const next = await publicClient.getBlockNumber()
    await c.write.anchor([ROOT_B, next])
    assert.equal(await a.read.rootAt([head]), ROOT_A)
    assert.equal(await a.read.rootAt([next]), ROOT_B)
    assert.equal(await a.read.latestRoot(), ROOT_B)
    assert.equal(await a.read.anchorCount(), 2n)
  })

  it('lets only the owner change the anchorer, and the old anchorer loses access', async () => {
    await viem.assertions.revertWithCustomError(
      (await as(a, stranger)).write.setAnchorer([nextAnchorer!.account.address]),
      a,
      'OwnableUnauthorizedAccount',
    )
    await viem.assertions.revertWithCustomError((await as(a, owner)).write.setAnchorer([zeroAddress]), a, 'ZeroAddress')
    await viem.assertions.emitWithArgs((await as(a, owner)).write.setAnchorer([nextAnchorer!.account.address]), a, 'AnchorerChanged', [
      anchorer!.account.address,
      nextAnchorer!.account.address,
    ])
    await viem.assertions.revertWithCustomError((await as(a, anchorer)).write.anchor([ROOT_A, head]), a, 'NotAnchorer')
    await (await as(a, nextAnchorer)).write.anchor([ROOT_A, head])
    assert.equal(await a.read.rootAt([head]), ROOT_A)
  })

  it('refuses a zero anchorer at deploy and disables renounceOwnership', async () => {
    await assert.rejects(viem.deployContract('ZhenAnchor', [owner!.account.address, zeroAddress]))
    await viem.assertions.revertWithCustomError((await as(a, owner)).write.renounceOwnership(), a, 'RenounceDisabled')
  })
})

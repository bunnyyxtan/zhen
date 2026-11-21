// Interop: the web API's own signing module against the deployed contract. Signing and recovering in viem
// alone would only prove viem agrees with itself; this proves ZhenRegistry accepts what the API produces.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { network } from 'hardhat'
import { parseEther } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { KIND, LEVEL, circuitSubject, processorSubject, registryDomain, signVerdict } from '../../apps/web/lib/badge-typed.ts'
import type { BadgeVerdict } from '../../apps/web/lib/badge-typed.ts'
import { REGISTRY_ABI, attestArgs } from '../../apps/web/lib/registry-abi.ts'
import type { SignResponse } from '../../apps/web/lib/registry-abi.ts'

const FEE = parseEther('0.01')
const { viem } = await network.create()
const [owner, seller] = await viem.getWalletClients()
const publicClient = await viem.getPublicClient()
const chainId = await publicClient.getChainId()
const apiSigner = privateKeyToAccount(generatePrivateKey())

async function setup() {
  const registry = await viem.deployContract('ZhenRegistry', [owner!.account.address, apiSigner.address, FEE])
  const processor = await viem.deployContract('MockProcessor')
  for (const id of [30n, 31n]) await processor.write.setOwner([id, seller!.account.address])
  const block = await publicClient.getBlockNumber()
  const now = (await publicClient.getBlock()).timestamp
  return { registry, cpu: processor.address, block, now }
}

describe('API signing module against ZhenRegistry', () => {
  it('derives the same circuit and processor subjects as the contract', async () => {
    const { registry } = await setup()
    const cpu = '0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6'
    assert.equal(await registry.read.circuitSubject([cpu, 1961n]), circuitSubject(cpu, 1961))
    assert.equal(processorSubject(cpu), `0x${'0'.repeat(24)}${cpu.slice(2)}`)
  })

  it('signs a verdict the contract recovers and badges', async () => {
    const { registry, cpu, block, now } = await setup()
    const v: BadgeVerdict = {
      subject: circuitSubject(cpu, 30),
      kind: KIND.circuit,
      verdictHash: `0x${'ab'.repeat(32)}`,
      level: LEVEL.clear,
      checkedAtBlock: block,
      seller: seller!.account.address,
      nonce: 123456789n,
      deadline: now + 900n,
    }
    const sig = await signVerdict(apiSigner, registryDomain(chainId, registry.address), v)
    const r = await viem.getContractAt('ZhenRegistry', registry.address, { client: { wallet: seller! } })
    await r.write.attest([v, sig, cpu, 30n], { value: FEE })
    assert.equal(await registry.read.isVerified([v.subject]), true)
    const badge = await registry.read.badgeOf([v.subject])
    assert.equal(badge.seller.toLowerCase(), seller!.account.address.toLowerCase())
    assert.equal(badge.verdictHash, v.verdictHash)
  })

  it('badges through the browser ABI from the sign API answer, as the badge button sends it', async () => {
    const { registry, cpu, block, now } = await setup()
    const v: BadgeVerdict = {
      subject: circuitSubject(cpu, 30),
      kind: KIND.circuit,
      verdictHash: `0x${'ef'.repeat(32)}`,
      level: LEVEL.caution,
      checkedAtBlock: block,
      seller: seller!.account.address,
      nonce: 2n ** 200n + 7n, // a full 256-bit nonce must survive the decimal string round trip
      deadline: now + 900n,
    }
    const signature = await signVerdict(apiSigner, registryDomain(chainId, registry.address), v)
    // The JSON shape the route returns: big numbers as decimal strings.
    const answer: SignResponse = JSON.parse(
      JSON.stringify({
        ok: true,
        chainId,
        registry: registry.address,
        verdict: { ...v, checkedAtBlock: v.checkedAtBlock.toString(), nonce: v.nonce.toString(), deadline: v.deadline.toString() },
        signature,
        attest: { processor: cpu, id: '30' },
      }),
    )
    const fee = await publicClient.readContract({ address: answer.registry, abi: REGISTRY_ABI, functionName: 'fee' })
    await seller!.writeContract({ address: answer.registry, abi: REGISTRY_ABI, functionName: 'attest', args: attestArgs(answer), value: fee })
    const badge = await publicClient.readContract({ address: registry.address, abi: REGISTRY_ABI, functionName: 'badgeOf', args: [v.subject] })
    assert.equal(badge.verdictHash, v.verdictHash)
    assert.equal(badge.level, LEVEL.caution)
    assert.equal(await publicClient.readContract({ address: registry.address, abi: REGISTRY_ABI, functionName: 'isVerified', args: [v.subject] }), true)
  })

  it('is rejected under another contract address (domain binding)', async () => {
    const { registry, cpu, block, now } = await setup()
    const other = await setup()
    const v: BadgeVerdict = {
      subject: circuitSubject(cpu, 31),
      kind: KIND.circuit,
      verdictHash: `0x${'cd'.repeat(32)}`,
      level: LEVEL.caution,
      checkedAtBlock: block,
      seller: seller!.account.address,
      nonce: 1n,
      deadline: now + 900n,
    }
    const sig = await signVerdict(apiSigner, registryDomain(chainId, other.registry.address), v)
    const r = await viem.getContractAt('ZhenRegistry', registry.address, { client: { wallet: seller! } })
    await viem.assertions.revertWithCustomError(r.write.attest([v, sig, cpu, 31n], { value: FEE }), registry, 'BadSignature')
  })
})

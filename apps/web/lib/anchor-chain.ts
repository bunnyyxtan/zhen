import 'server-only'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { InclusionProof } from '@zhen/core'
import type { Verdict } from '@zhen/indexer'
import { inclusionProof } from './merkle'

// Function selectors of ZhenAnchor (computed with viem: toFunctionSelector).
const SEL_ROOT_AT = '0xeaa38b41' // rootAt(uint64)
const SEL_LATEST_BLOCK = '0x07e2da96' // latestBlock()
const SEL_ANCHOR_COUNT = '0x34f96c8c' // anchorCount()
const SEL_OWNER = '0x8da5cb5b' // owner()
const SEL_ANCHORER = '0x84609921' // anchorer()

const CACHE_MS = 60_000
const RPC_TIMEOUT_MS = 5000
const ZERO_ROOT = `0x${'00'.repeat(32)}`
const EXPLORER_ADDRESS = 'https://web3.okx.com/explorer/x-layer/address/'
const EXPLORER_TX = 'https://web3.okx.com/explorer/x-layer/tx/'

export interface AnchorConfig {
  readonly address: string
  readonly chainId: number
  /** RPC the server reads through. May be a private endpoint; never sent to the browser. */
  readonly rpcUrl: string
  /** Public RPC the browser reads through, set separately so a private ZHEN_RPC never reaches a page. */
  readonly publicRpcUrl: string
}

/** Anchoring is off until ZHEN_ANCHOR_ADDRESS names a deployed ZhenAnchor. Off means no proof and no panel anywhere. */
export function anchorConfig(): AnchorConfig | undefined {
  const address = process.env.ZHEN_ANCHOR_ADDRESS?.trim().toLowerCase()
  if (!address || !/^0x[0-9a-f]{40}$/.test(address)) return undefined
  const rpcUrl = process.env.ZHEN_ANCHOR_RPC ?? process.env.ZHEN_RPC ?? 'https://rpc.xlayer.tech'
  return {
    address,
    chainId: Number(process.env.ZHEN_ANCHOR_CHAIN_ID ?? 196),
    rpcUrl,
    publicRpcUrl: process.env.ZHEN_ANCHOR_PUBLIC_RPC ?? 'https://rpc.xlayer.tech',
  }
}

export function anchorExplorerUrl(address: string): string {
  return `${EXPLORER_ADDRESS}${address}`
}

export function anchorTxExplorerUrl(txHash: string): string {
  return `${EXPLORER_TX}${txHash}`
}

async function ethCallAt(url: string, cfg: AnchorConfig, data: string): Promise<string> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: cfg.address, data }, 'latest'] }),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  })
  const body = (await res.json()) as { result?: string; error?: { message: string } }
  if (typeof body.result !== 'string') throw new Error(body.error?.message ?? 'eth_call failed')
  return body.result
}

/** Reads through the configured RPC, then the public one if that fails, so a slow endpoint never reads as "not anchored". */
async function ethCall(cfg: AnchorConfig, data: string): Promise<string> {
  const urls = cfg.publicRpcUrl === cfg.rpcUrl ? [cfg.rpcUrl, cfg.rpcUrl] : [cfg.rpcUrl, cfg.publicRpcUrl, cfg.publicRpcUrl]
  let last: unknown
  for (const url of urls) {
    try {
      return await ethCallAt(url, cfg, data)
    } catch (err) {
      last = err
    }
  }
  throw last
}

const word = (n: number): string => n.toString(16).padStart(64, '0')

export interface AnchorState {
  readonly latestBlock: number
  readonly count: number
}

let stateHit: { at: number; value: AnchorState | undefined } | undefined
const rootHits = new Map<number, { at: number; value: string | undefined }>()

/** Latest anchored snapshot block and number of anchors, cached for a minute. Undefined when off or unreachable. */
export async function anchorState(): Promise<AnchorState | undefined> {
  const cfg = anchorConfig()
  if (!cfg) return undefined
  if (stateHit && Date.now() - stateHit.at < CACHE_MS) return stateHit.value
  let value: AnchorState | undefined
  try {
    const [b, c] = await Promise.all([ethCall(cfg, SEL_LATEST_BLOCK), ethCall(cfg, SEL_ANCHOR_COUNT)])
    value = { latestBlock: Number(BigInt(b)), count: Number(BigInt(c)) }
  } catch {
    return undefined
  }
  stateHit = { at: Date.now(), value }
  return value
}

/** The root anchored on-chain for a snapshot block, or undefined when none is anchored (or the RPC is unreachable). */
export async function onChainRoot(snapshotBlock: number): Promise<string | undefined> {
  const cfg = anchorConfig()
  if (!cfg) return undefined
  const hit = rootHits.get(snapshotBlock)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value
  let value: string | undefined
  try {
    const r = (await ethCall(cfg, `${SEL_ROOT_AT}${word(snapshotBlock)}`)).toLowerCase()
    value = r === ZERO_ROOT || r === '0x' ? undefined : r
  } catch {
    // Unreachable is not "not anchored": answer undefined now, but do not remember it, so the next read tries again.
    return undefined
  }
  if (rootHits.size > 50) rootHits.clear()
  rootHits.set(snapshotBlock, { at: Date.now(), value })
  return value
}

/** /status warns when the latest snapshot has been live this many hours without its root anchored. */
export const ANCHOR_WARN_HOURS = 3

const blockTimes = new Map<number, number>()

/** How long ago X Layer block `block` was produced, in hours. A block's time never changes, so reads are cached for good. */
export async function blockAgeHours(block: number): Promise<number | undefined> {
  const cfg = anchorConfig()
  if (!cfg) return undefined
  let ts = blockTimes.get(block)
  if (ts === undefined) {
    try {
      const res = await fetch(cfg.rpcUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getBlockByNumber', params: [`0x${block.toString(16)}`, false] }),
        signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
      })
      const body = (await res.json()) as { result?: { timestamp?: string } }
      if (!body.result?.timestamp) return undefined
      ts = Number(BigInt(body.result.timestamp))
      blockTimes.set(block, ts)
    } catch {
      return undefined
    }
  }
  return Math.max(0, (Date.now() / 1000 - ts) / 3600)
}

export interface AnchorEvent {
  readonly root: string
  readonly snapshotBlock: number
  readonly txHash: string
  readonly blockNumber: number
  /** Unix seconds of the anchoring block, when known. */
  readonly time?: number | null
}

/** Anchors recorded next to the snapshot by scripts/anchor-root.mjs. Public RPCs cap eth_getLogs ranges, so this is the reliable source. */
function recordedAnchors(): AnchorEvent[] {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), 'data', 'anchors.json'), 'utf8')) as AnchorEvent[]
  } catch {
    return []
  }
}

/** Block ZhenAnchor (0xb29e…c006) was deployed at on X Layer. */
const ANCHOR_DEPLOY_BLOCK = 77_007_046

// keccak256("Anchored(bytes32,uint64,address)")
const TOPIC_ANCHORED = '0x04c6e8902af2455403f7e7d6149fbf152c5b047361b508768fbc613faadf38bf'

/**
 * The most recent anchors, newest first. ZHEN_ANCHOR_FROM_BLOCK overrides the deploy block of the production ZhenAnchor
 * so the log query stays small. Cached for a minute.
 */
let historyHit: { at: number; value: AnchorEvent[] } | undefined
export async function anchorHistory(limit = 10): Promise<AnchorEvent[]> {
  const cfg = anchorConfig()
  const from = Number(process.env.ZHEN_ANCHOR_FROM_BLOCK || ANCHOR_DEPLOY_BLOCK)
  if (!cfg || !Number.isInteger(from) || from < 0) return []
  const recorded = recordedAnchors()
  if (historyHit && Date.now() - historyHit.at < CACHE_MS) return historyHit.value.slice(0, limit)
  let value: AnchorEvent[] = []
  try {
    const res = await fetch(cfg.rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_getLogs',
        params: [{ address: cfg.address, topics: [TOPIC_ANCHORED], fromBlock: `0x${from.toString(16)}`, toBlock: 'latest' }],
      }),
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
    })
    const body = (await res.json()) as { result?: { topics: string[]; transactionHash: string; blockNumber: string }[] }
    value = (body.result ?? [])
      .map((l) => ({ root: l.topics[1] ?? '', snapshotBlock: Number(BigInt(l.topics[2] ?? '0x0')), txHash: l.transactionHash, blockNumber: Number(BigInt(l.blockNumber)) }))
      .sort((a, b) => b.snapshotBlock - a.snapshotBlock)
  } catch {
    value = []
  }
  // Merge the recorded list with whatever the live query found (a newer anchor not yet in the file).
  const seen = new Set(recorded.map((a) => a.txHash))
  value = [...recorded, ...value.filter((a) => !seen.has(a.txHash))].sort((a, b) => b.snapshotBlock - a.snapshotBlock)
  historyHit = { at: Date.now(), value }
  return value.slice(0, limit)
}

export interface AnchorInfo {
  readonly address: string
  readonly chainId: number
  /** True when ZhenAnchor holds exactly this proof's root for its snapshot block. */
  readonly anchored: boolean
  readonly snapshotBlock: number
  /** Latest snapshot block anchored on-chain, when readable. */
  readonly latestAnchoredBlock: number | null
  readonly explorer: string
  /** Transaction hash of the Anchored event when resolved on-chain. */
  readonly txHash?: string | null
  readonly txExplorer?: string | null
}

export interface VerdictAnchor {
  readonly proof: InclusionProof
  readonly anchor: AnchorInfo
}

const txHits = new Map<number, { at: number; txHash: string | null }>()

/**
 * Finds the Anchored(root, snapshotBlock, by) transaction hash near snapshotBlock using a single JSON-RPC batch
 * within X Layer public RPC's 100-block eth_getLogs window. Once found, a snapshot's anchor tx never changes.
 */
async function anchorTxForSnapshot(cfg: AnchorConfig, snapshotBlock: number, root: string): Promise<string | null> {
  const hit = txHits.get(snapshotBlock)
  if (hit && (hit.txHash !== null || Date.now() - hit.at < CACHE_MS)) return hit.txHash
  if (txHits.size > 50) txHits.clear()
  const snapTopic = `0x${word(snapshotBlock)}`
  const rootTopic = root.toLowerCase()
  const batch = Array.from({ length: 15 }, (_, i) => {
    const from = snapshotBlock + i * 100
    const to = from + 99
    return {
      jsonrpc: '2.0',
      id: i + 1,
      method: 'eth_getLogs',
      params: [
        {
          address: cfg.address,
          topics: [TOPIC_ANCHORED, rootTopic, snapTopic],
          fromBlock: `0x${from.toString(16)}`,
          toBlock: `0x${to.toString(16)}`,
        },
      ],
    }
  })
  let txHash: string | null = null
  try {
    const res = await fetch(cfg.rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(batch),
      signal: AbortSignal.timeout(6000),
    })
    const items = (await res.json()) as { result?: { transactionHash?: string }[] }[]
    if (Array.isArray(items)) {
      for (const item of items) {
        const found = item.result?.[0]?.transactionHash
        if (found) {
          txHash = found.toLowerCase()
          break
        }
      }
    }
  } catch {
    return null
  }
  txHits.set(snapshotBlock, { at: Date.now(), txHash })
  return txHash
}

/**
 * Proof and anchor status for a public verdict. Undefined while anchoring is off (no ZHEN_ANCHOR_ADDRESS) or when the
 * verdict is not in the snapshot's tree, so nothing about anchoring appears until a ZhenAnchor is configured.
 */
export async function anchorForVerdict(verdict: Verdict): Promise<VerdictAnchor | undefined> {
  const cfg = anchorConfig()
  if (!cfg) return undefined
  const proof = inclusionProof(verdict)
  if (!proof) return undefined
  const [root, state, txHash] = await Promise.all([
    onChainRoot(proof.snapshotBlock),
    anchorState(),
    anchorTxForSnapshot(cfg, proof.snapshotBlock, proof.root),
  ])
  // When X Layer could not be read, the anchorer's own record of what it posted (data/anchors.json) answers instead, so a
  // flaky RPC never turns an anchored snapshot into "not anchored". The browser still checks the chain itself.
  const record = recordedAnchors().find((a) => a.snapshotBlock === proof.snapshotBlock && a.root.toLowerCase() === proof.root.toLowerCase())
  const anchored = root !== undefined ? root === proof.root.toLowerCase() : Boolean(record)
  const latestRecorded = recordedAnchors().reduce((m, a) => Math.max(m, a.snapshotBlock), 0) || null
  return {
    proof,
    anchor: {
      address: cfg.address,
      chainId: cfg.chainId,
      anchored,
      snapshotBlock: proof.snapshotBlock,
      latestAnchoredBlock: state?.latestBlock ?? latestRecorded,
      explorer: anchorExplorerUrl(cfg.address),
      txHash: anchored ? (txHash ?? record?.txHash ?? null) : null,
      txExplorer: anchored && (txHash ?? record?.txHash) ? anchorTxExplorerUrl((txHash ?? record?.txHash) as string) : null,
    },
  }
}

export interface AnchorRoles {
  readonly address: string
  readonly owner: string
  readonly anchorer: string
}

let rolesHit: { at: number; value: AnchorRoles | undefined } | undefined

/** Who owns ZhenAnchor and who may post roots, read from the contract so the page never states a stale address. */
export async function anchorRoles(): Promise<AnchorRoles | undefined> {
  const cfg = anchorConfig()
  if (!cfg) return undefined
  if (rolesHit && Date.now() - rolesHit.at < CACHE_MS) return rolesHit.value
  let value: AnchorRoles | undefined
  try {
    const [o, a] = await Promise.all([ethCall(cfg, SEL_OWNER), ethCall(cfg, SEL_ANCHORER)])
    const addr = (w: string): string => `0x${w.slice(-40)}`
    value = { address: cfg.address, owner: addr(o), anchorer: addr(a) }
  } catch {
    value = undefined
  }
  rolesHit = { at: Date.now(), value }
  return value
}

import 'server-only'
import { ANCHOR_SCHEME, buildLevels, leafHash, proofAt, publicVerdictHash, subjectId } from '@zhen/core'
import type { InclusionProof } from '@zhen/core'
import { readMerkleLeaves } from '@zhen/indexer'
import type { Verdict } from '@zhen/indexer'
import { indexDb } from './index-db'

interface Tree {
  readonly root: string
  readonly snapshotBlock: number
  readonly index: ReadonlyMap<string, number>
  readonly leaves: readonly string[]
  readonly levels: readonly (readonly string[])[]
}

let tree: Tree | null | undefined

/** The snapshot's Merkle tree, rebuilt once per process from the stored leaves (null when the snapshot has none). */
function load(): Tree | null {
  if (tree !== undefined) return tree
  const stored = readMerkleLeaves(indexDb())
  if (!stored) return (tree = null)
  const leaves = stored.rows.map((r) => r.leaf)
  const levels = buildLevels(leaves)
  tree = { root: stored.root, snapshotBlock: stored.snapshotBlock, index: new Map(stored.rows.map((r, i) => [r.subject_id, i])), leaves, levels }
  return tree
}

/** Root, snapshot block and leaf count of the snapshot's tree, or undefined when it has none. */
export function snapshotRoot(): { root: string; snapshotBlock: number; leaves: number } | undefined {
  const t = load()
  return t ? { root: t.root, snapshotBlock: t.snapshotBlock, leaves: t.leaves.length } : undefined
}

/**
 * Inclusion proof for a public verdict. Undefined unless the verdict is exactly what the snapshot's tree holds for its
 * subject (same public hash, same block), so a live-chain answer or anything newer than the snapshot never carries a proof.
 */
export function inclusionProof(verdict: Verdict): InclusionProof | undefined {
  const t = load()
  if (!t || verdict.subject.kind === 'netlist') return undefined
  const id = subjectId(verdict.subject)
  const at = t.index.get(id)
  if (at === undefined || verdict.checkedAtBlock !== t.snapshotBlock) return undefined
  const vh = publicVerdictHash(verdict)
  const leaf = leafHash(id, vh)
  if (t.leaves[at] !== leaf) return undefined
  return { scheme: ANCHOR_SCHEME, snapshotBlock: t.snapshotBlock, root: t.root, subjectId: id, verdictHash: vh, leaf, proof: proofAt(t.levels, at) }
}

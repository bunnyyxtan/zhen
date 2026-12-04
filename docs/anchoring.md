# Anchoring the index (design and verification)

Status: live. `ZhenAnchor` is deployed at `0xb29e3974d4819aa0907205077475449363a8c006` on X Layer (Sourcify exact match) and
the first root (snapshot block 76,928,093) is anchored. The site shows proofs, the verify panel, the status row and the
docs only while `ZHEN_ANCHOR_ADDRESS` is set.

## What is anchored

Every snapshot of the index carries a Merkle tree over the **public verdict** of every indexed circuit and processor
(12,280 circuits and 455 processors at snapshot block 76,928,093: 12,735 leaves). The root is written to `ZhenAnchor` on
X Layer. Anyone can then prove a verdict was in that snapshot without trusting Zhen's server.

## Format (`zhen-merkle-v2`)

| Part | Definition |
|---|---|
| subject id | circuit: `keccak256(abi.encode(uint8 1, address processor, uint256 id))` (same as `ZhenRegistry.circuitSubject`); processor: the address left-padded to 32 bytes |
| verdict hash | `keccak256` of the canonical JSON `{v:2, subject, level, checkedAtBlock, findings:[{code,severity,title,detail,data}]}` of the **public** verdict (keys sorted, `undefined` dropped) |
| leaf | `keccak256(0x00 ‖ subjectId ‖ verdictHash)` |
| node | `keccak256(0x01 ‖ min(a,b) ‖ max(a,b))`, so a proof is only the sibling hashes |
| order | leaves sorted by subject id; an odd node at the end of a level moves up unchanged |

The verdict hash covers the public verdict, not the engine verdict a badge signs, so a verifier holding only the public
API answer can recompute every leaf. Findings the public does not see (`HIDDEN_CODES`) never enter a leaf, a proof or
the snapshot tables, which store 32-byte hashes only. `packages/indexer/test/merkle.test.ts` pins this.

A proof covers each finding's `code`, `severity`, English `title`, English `detail` and `data`, so an edited title or
detail fails verification. Roots anchored before this (`zhen-merkle-v1`) did not cover title and detail; proofs saved
from those snapshots carry `scheme: "zhen-merkle-v1"` and still verify with that definition.

## Contract

`contracts/contracts/ZhenAnchor.sol`: `anchor(bytes32 root, uint64 snapshotBlock)`, callable only by the `anchorer`
(the owner can replace it). Snapshot blocks must strictly increase and cannot be in the future; a root is written once.
Reads: `rootAt(snapshotBlock)`, `latestRoot()`, `latestBlock()`, `anchorCount()`. Event: `Anchored(root, snapshotBlock, by)`.

## Verify a verdict yourself

```
npm install @noble/hashes
curl -O https://usezhen.xyz/verify.mjs   # the same file as scripts/verify.mjs
node verify.mjs 1056.2.323 --anchor <ZhenAnchor address> --rpc https://rpc.xlayer.tech
```

`scripts/verify.mjs` re-implements the hashing independently of `@zhen/core`, folds the proof from `/api/v1/check`,
and compares the result with `rootAt(snapshotBlock)` on X Layer. Exit code 0 means the verdict is in the anchored root.
Always pin `--anchor` to the address published in the README; without it the script trusts the address in the response.

## Operating it

1. `node contracts/scripts/compile-anchor.mjs` builds `contracts/anchor/zhen-anchor-build.json` (solc 0.8.28, same settings as the registry).
2. `node contracts/scripts/anchor-deploy-page.mjs --db apps/web/data/zhen.db` serves a local page where the owner signs
   the deploy and each anchor in their own wallet, with the estimated cost shown first.
3. `node contracts/scripts/verify-anchor-sourcify.mjs <address> <deployTxHash>` verifies the source on Sourcify.
4. Set `ZHEN_ANCHOR_ADDRESS` (and `ZHEN_ANCHOR_FROM_BLOCK`, the deploy block) on the site. Both are public values.

`npm run refresh` rebuilds the tree before every snapshot (`zhen-index merkle`, about 45 s). A new snapshot has a new
root, so each refresh (run automatically every second day) needs its own anchor; until it is anchored the panel says so and the button reports that no
root is anchored for that snapshot yet.

## Automatic anchoring

`refresh.yml` runs `scripts/anchor-root.mjs` after the refresh and before the snapshot is committed, so the root is
on-chain before the site serves the snapshot. The decision rules (`planAnchor`, tested in
`packages/indexer/test/anchor-plan.test.ts`) never overwrite a root, never send from a wallet that is not the anchorer,
and skip quietly when this exact root is already anchored. A failure is reported on the run but never blocks the refresh.

Setup, once, by the owner (no key ever goes through chat or the repo):

1. `node contracts/scripts/new-anchorer.mjs --copy` creates a dedicated wallet. The key is saved only in
   `contracts/.env.anchorer` (gitignored) and is not printed; the script prints the address.
2. Send about 0.01 OKB to that address on X Layer. An anchor costs about 0.0000011 OKB.
3. From the owner wallet, call `setAnchorer(address)` (deploy page, step 3).
4. Add the repository secret `ZHEN_ANCHORER_KEY` (Settings, Secrets and variables, Actions) with the key from step 1.

Until the secret exists the step skips with a notice. The anchorer wallet holds only a little OKB and can do one thing:
post a root for a newer snapshot block. If its key leaks, the owner calls `setAnchorer` with a new address. The worst a
thief can do first is post a junk root at a recent block, which blocks real anchors only until the chain passes that
block (about a day); it cannot change any root already posted.

`/status` shows a warning when the latest snapshot has been live for 3 hours or more without its root anchored.

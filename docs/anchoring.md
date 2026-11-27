# Anchoring the index (design and verification)

Status: built and tested locally. Not deployed. Nothing public (site, `llms.txt`, OpenAPI, agent card) mentions anchoring
until a real root is on X Layer mainnet. The site shows no proof, panel or status row while `ZHEN_ANCHOR_ADDRESS` is unset.

## What is anchored

Every snapshot of the index carries a Merkle tree over the **public verdict** of every indexed circuit and processor
(12,280 circuits and 455 processors at snapshot block 76,928,093: 12,735 leaves). The root is written to `ZhenAnchor` on
X Layer. Anyone can then prove a verdict was in that snapshot without trusting Zhen's server.

## Format (`zhen-merkle-v1`)

| Part | Definition |
|---|---|
| subject id | circuit: `keccak256(abi.encode(uint8 1, address processor, uint256 id))` (same as `ZhenRegistry.circuitSubject`); processor: the address left-padded to 32 bytes |
| verdict hash | `keccak256` of the canonical JSON `{v:1, subject, level, checkedAtBlock, findings:[{code,severity,data}]}` of the **public** verdict (keys sorted, `undefined` dropped) |
| leaf | `keccak256(0x00 ‖ subjectId ‖ verdictHash)` |
| node | `keccak256(0x01 ‖ min(a,b) ‖ max(a,b))`, so a proof is only the sibling hashes |
| order | leaves sorted by subject id; an odd node at the end of a level moves up unchanged |

The verdict hash covers the public verdict, not the engine verdict a badge signs, so a verifier holding only the public
API answer can recompute every leaf. Findings the public does not see (`HIDDEN_CODES`) never enter a leaf, a proof or
the snapshot tables, which store 32-byte hashes only. `packages/indexer/test/merkle.test.ts` pins this.

## Contract

`contracts/contracts/ZhenAnchor.sol`: `anchor(bytes32 root, uint64 snapshotBlock)`, callable only by the `anchorer`
(the owner can replace it). Snapshot blocks must strictly increase and cannot be in the future; a root is written once.
Reads: `rootAt(snapshotBlock)`, `latestRoot()`, `latestBlock()`, `anchorCount()`. Event: `Anchored(root, snapshotBlock, by)`.

## Verify a verdict yourself

```
npm install @noble/hashes
node scripts/verify.mjs 1056.2.323 --anchor <ZhenAnchor address> --rpc https://rpc.xlayer.tech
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
root, so each daily refresh needs its own anchor; until it is anchored the panel says so and the button reports that no
root is anchored for that snapshot yet.

# What Zhen can and cannot claim

Every sentence Zhen shows a buyer, a judge or an affiliate must be true from public chain data alone. This page
lists what that data supports. `packages/indexer/test/claims.test.ts` fails the build when banned wording returns.

## What Zhen sees

- Every processor deployed through the TapeOut factory on X Layer, its name and its deployer (where indexed).
- Every taped-out circuit: its netlist bytes, its holder (`ownerOf`) and the block it was indexed at.
- FabX's public PoD task data: tasks, test vectors, miner records, and designs once they are started.

## What Zhen cannot see

- **Sealed FabX commitments.** A miner first posts only a hash of the design (`commitDesign`) and reveals it later. Until the reveal, nobody can tell what the design is, Zhen included. An earlier sealed submission can surface after Zhen's check.
- **Anything off X Layer:** designs on other chains, in files, in chats or on paper.
- **Anything after the index block.** A verdict is true as of its `checkedAtBlock`, not today.
- **Value or intent.** Zhen does not judge what a circuit is worth or why someone copied it.

## How to word it

| Say | Never say |
|---|---|
| No other taped-out circuit carries these bytes yet | No copy anywhere; unique; original |
| Origin design: first public tape-out | The original; the real creator |
| Common template held by N wallets | Scam; copycat (for shared starter templates) |
| Taped out first (public order) | Invented first; came up with it first |
| Leading revealed design for GC-xxx | The best design; will win the task |
| No issues found in these checks | Safe; safe to buy; verified original; guaranteed; Zhen Verified |
| Same name as FAB-Genisis, different deployer | Scam; fake; stolen (the evidence is the deployer, not intent) |
| As of block N | Now; currently (without the block) |

Rules:

1. A "no match" result and a "nobody did this earlier" result are different statements. Zhen can make only the first.
2. Every finding about originality or rank carries `SEALED_NOTE` (`packages/indexer/src/verdict.ts`).
3. Every result shows the block it was read at.
4. Name findings come from deployer evidence. Never call a processor fake or a seller a thief.
5. Findings that have not been disclosed to the affected party stay out of public copy until they have been.
6. Numbers on the site are computed from the snapshot by code, never typed by hand. Check what a count includes before you print it (a duplicate group's first circuit is not a copy).
7. Before a demo, a post or a reply to TapeOut or FabX people: read the claim against this page.

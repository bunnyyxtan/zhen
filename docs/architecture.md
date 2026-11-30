# Zhen architecture (v1)

Zhen tells a buyer, before paying, whether a TapeOut circuit, processor or netlist on X Layer is what the seller says it is.

Decisions (2026-11-18):
- Revenue: checks are free; sellers pay OKB for a seller badge.
- Onchain: a ZhenRegistry contract on X Layer.
- Hosting: Cloudflare (a Worker in front of a container running the Next.js server).
- Scope: all 426 processors.

## What the spikes proved (read-only, X Layer 196)

| Question | Answer | Source |
|---|---|---|
| Can we read every circuit? | Yes. `netlist(id)`, `circuitInfo(id)`, `ownerOf(id)` per processor; factory `cpuCount`/`cpuAt` | rpc.xlayer.tech, batches of at most 10 |
| How common are copies? | FAB-Genisis: 7,021 circuits, 1,352 unique netlists, 252 duplicate groups. Top: 1,492 copies / 52 wallets (task 48); 212 copies / 65 wallets (task 98) | `scripts/spike-pod-snapshot.mjs` |
| Is "same function" a clone signal on the PoD processor? | No. Every circuit solves a FabX task, so functional equality means same task. Up to 64 distinct designs compete per task. On PoD, ranking is by task + cost + order, not "same logic" | FabX `/v1/pod/miners` gives circuitId, taskId, start block, owner |
| Who taped it out first, and when? | Binary search of `nextId()` with historical `eth_call` (about 22 calls), then the logs of that one block: `TapedOut` topic0 `0xc11215e417669c143c8a07aeb778034c0a0a85ebdf305d64a629b19a7a9ce031` (topics[1] = id), plus the ERC-721 mint `Transfer` (to = taper) | Live test on My4004 #1 |
| Commitments | `commitDesign(address,bytes32)` is sealed; it can be matched only after `start` reveals it | Mining contract `0x4F6A2312D80753BdAFd35DDB1Bf4BB14C43F8265` |

## Full index (first sync, block 76,172,791)

Built by `packages/indexer` from `node packages/indexer/dist/cli.js sync`, in about 25 minutes on public RPC.

- **Coverage:** 426 processors, 11,582 circuits, and 2,070 unique netlists. No circuits are missing and none are ill-formed.
- **Exact copies:** 9,853 circuits sit in duplicate groups, and 38 netlists were copied across more than one processor.
- **Functional twins:** 162 behaviour fingerprints are shared by more than one distinct netlist (rewired twins). Fingerprints split into 987 exhaustive and 1,083 sampled.
- **REF:** 49 netlists use REF. Three real REF circuits match onchain `step`/`eval` exactly (`packages/core/test/live.test.ts`).
- **Name clones:** 33 groups.
  - Five processors are named "FAB-Genisis", the name of the real FabX PoD processor.
  - Others: "My4004" ×4, "XDOG" ×6, "TapeAI" ×4.
- **PoD records:** 7,028 from FabX.

## Verdict engine (implemented: `packages/indexer/src/verdict.ts`, CLI `zhen-index verdict`)

PoD cost follows fabx.tech/en/pod/formula: `A = NAND + 6·LATCH`, `d` = longest combinational path to an output or latch input, `C = A·max(d,1)^3`. REF is not eligible.

Rankings count only designs that pass the task's FabX test vectors. Each vector covers `cycles` beats from the zero state, with `ceil(nIn/8)` input bytes and `ceil(nOut/8)` output bytes per cycle. This layout was inferred, then confirmed by 1,311 of 1,314 mined designs passing and a wrong circuit failing.

Live findings at block 76,178,827:
- **GC-098's vectors are degenerate.** All 256 expected outputs are 0, because a 3-stage pipeline is checked over only 2 cycles. A constant-0 circuit with C = 17 passes and leads the task, so Zhen flags `POD_WEAK_VECTORS` and does not rank that task. **Report this to FabX privately before any public demo.**
- 3 mined designs (11 circuits) fail their own task's vectors, on tasks 13, 14 and 94.

Finding codes:

| Area | Codes |
|---|---|
| Provenance | `ORIGIN`, `COMMON_TEMPLATE`, `OWN_REMINT`, `TRIVIAL_DESIGN`, `DUPLICATE` (caution), `ALREADY_TAPED_OUT` (netlist, caution) |
| Twins | `SAME_FUNCTION` (truth-table or sampled proof; info (first design) / caution (later)) |
| PoD | `POD_LEADER`, `POD_NOT_BEST`, `POD_TIE_LOST` (info: mining notes), `POD_FAILS_VECTORS` (caution), `POD_WEAK_VECTORS`, `POD_INELIGIBLE_REF` (caution) |
| Processor | `OFFICIAL_PROCESSOR`, `IMPERSONATES_KNOWN` (danger), `NAME_SHARED_EARLIER`, `NAME_SHARED_LATER`, `NAME_CONTAINS_KNOWN`, `NAME_DEPLOYER_LOOKALIKES`, `NAME_CLEAR`, `SAME_DEPLOYER`, `NO_CIRCUITS` |

Level is the worst severity (`clear` / `caution` / `danger`). `verdictHash` = keccak256 of the canonical JSON of {v, subject, level, checkedAtBlock, findings(code, severity, data)}.

## Verdict model

For a target that is either a taped circuit `(processor, id)` or a raw netlist (hex, hashed in the browser):

1. **Exact copies**: keccak256 of the netlist bytes. Count, wallets, first circuit, first taper and block.
2. **Functional twins**: a truth-table or state-table fingerprint for nIn + nState ≤ 20. Same behaviour with different wiring is the "rewired clone".
3. **PoD context** (FAB-Genisis only):
   - which task it solves;
   - its rank by cost among the task's distinct designs;
   - whether an equal-or-cheaper design was used earlier ("you would be second; earlier wins ties").
4. **Processor identity**:
   - the name, and other processors sharing a normalized name ("My4004" / "My 4004");
   - the creator, the creation block, and the circuit count.
5. **Freshness**: every verdict carries `checkedAtBlock`. The UI re-checks live, so a badge older than the latest index shows "re-check".

Privacy rule: a raw netlist never leaves the browser. Fingerprints are computed client-side by `@zhen/core`; only the hashes go to the API.

## Badge (ZhenRegistry)

The badge binds to one of:
- a taped circuit `(processor, circuitId)`;
- a netlist hash, for designs sold before tape-out. The buyer can verify the delivered netlist against this hash.

Flow:
1. The seller requests a check.
2. The Zhen API signs an EIP-712 verdict over chainId 196, the registry address, the seller (`msg.sender`), the subject, the verdictHash, `checkedAtBlock`, a nonce and a deadline.
3. The seller calls `attest(...)` with the fee.
4. The registry stores the badge and emits `Attested`. The owner can rotate the signer, set the fee, revoke a badge and withdraw.

Keys (deployer, signer) are created and held by the user. Deployment runs as steps the user executes.

## Repo layout

```
zhen/
  packages/core      TS: TAP-02 decode, validate, bit-sliced eval, fingerprints. Runs in browser and node. vitest.
  packages/indexer   node: factory -> processors -> circuits snapshot, incremental by nextId, FabX miners join, lazy first-taper lookup.
  contracts/         ZhenRegistry + tests (Foundry if forge.exe runs here, else Hardhat + viem).
  apps/web           Next.js on Cloudflare: check page, processor search, seller badge flow (wagmi, OKX Wallet), /api/v1/check.
  scripts/           spikes and one-off tools.
```

Storage: Postgres (Neon) once the snapshot verdicts are proven correct. Until then, JSON snapshots in `data/` (gitignored).

## Build order

1. `core` with tests against TAP-02 vectors and live `eval`/`step`.
2. A full 426-processor snapshot, and correct verdicts for three real cases:
   - the 1,492-copy group on task 48;
   - the My4004 / My 4004 name clones;
   - a unique design.
3. The web check page on the snapshot.
4. Postgres + cron, ZhenRegistry + security review, the badge flow.
5. The demo video, the submission.

## RPC limits to respect

- `eth_getLogs` is limited to 100 blocks.
- JSON-RPC batches are limited to about 10 calls.
- Parallel bursts get rate-limited, so the indexer keeps a persisted cursor and backs off.
- Blocks are about 1 s apart.

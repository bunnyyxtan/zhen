<div align="center">

# Zhen

**Copy checks for TapeOut circuits and processors on X Layer.**

Before you pay for a TapeOut circuit or processor, Zhen tells you whether it is a copy, a look-alike or a losing
mining design, from every circuit ever taped out on X Layer.

Live app: **[usezhen.xyz](https://usezhen.xyz)**

[![CI](https://github.com/bunnyyxtan/zhen/actions/workflows/ci.yml/badge.svg)](https://github.com/bunnyyxtan/zhen/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-black.svg)](LICENSE)
![X Layer](https://img.shields.io/badge/X%20Layer-chain%20196-black)
![Node](https://img.shields.io/badge/node-%E2%89%A522.13-black)

</div>

---

## Why

TapeOut turns logic circuits into onchain assets on X Layer, and FabX's proof-of-design (PoD) mining pays a bonus
to the lowest-cost design for each task. That makes circuits worth buying, and worth copying:

- **Most circuits repeat a netlist that was taped out earlier.** A listing never says which one came first.
- **Processor names can be reused.** Several processors carry the FabX PoD processor's name, deployed by other
  wallets.
- **Most mining designs do not lead their task.** Only the lowest-cost design that passes FabX's test vectors earns
  the task bonus, and a buyer cannot see the ranking.

Zhen reads all of it from public chain data and FabX's public PoD data, and gives a buyer a verdict in one step.

## What it does

| | |
|---|---|
| **Check** | Paste a TapeOut name (`1961.2.323`), a processor or wallet address, `address #id` or a netlist hash and get a verdict with every finding and the X Layer block it was read at. |
| **Verdict pages** | Every circuit (`/c/<processor>/<id>`), processor (`/processors/<address>`) and netlist (`/n/<hash>`) has its own server-rendered page that can be linked from a listing. |
| **Overview** | The index in numbers, the most repeated netlists and the names used by several processors. |
| **Processors** | A directory of every processor: circuits, deployer, creation block and whether its name is shared. |
| **PoD tasks** | Every FabX task's revealed designs ranked by cost, exactly as the verdict engine ranks them. |
| **Address pages** | What a seller holds and which processors it deployed. |
| **Check API** | `GET /api/v1/check` for marketplaces and bots. |
| **Seller badges** | A seller can record a signed, non-danger verdict onchain in `ZhenRegistry`. A circuit badge belongs to the holder who recorded it and stops counting once the circuit changes hands. |

### Findings

Each verdict is a list of findings. The level is the most severe one: **Issues found**, **Worth a closer look** or
**No issues found in these checks**. Zhen never says a subject is "safe".

| Area | Findings |
|---|---|
| Copies | `COPY_OF_EARLIER` copy of a circuit taped out earlier · `COPIED_LATER` first public taper, copied later · `UNIQUE_NETLIST` no public copy on X Layer yet · `ALREADY_TAPED_OUT` / `NO_MATCH` for a bare netlist |
| Logic | `SAME_FUNCTION` same behaviour as differently wired circuits (truth-table fingerprint) |
| Processor | `OFFICIAL_PROCESSOR` · `IMPERSONATES_KNOWN` known processor's name, different deployer · `NAME_SHARED_EARLIER` / `NAME_SHARED_LATER` · `SAME_DEPLOYER` · `NO_CIRCUITS` |
| Mining | `POD_LEADER` · `POD_NOT_BEST` rank n of m · `POD_TIE_LOST` · `POD_FAILS_VECTORS` · `POD_INELIGIBLE_REF` |

What Zhen can and cannot claim is written down in [docs/claims.md](docs/claims.md) and enforced by a test.

## How it works

```mermaid
flowchart LR
  subgraph XL [X Layer, chain 196]
    F[TapeOut factory] --> P[Processors]
    P --> C[Circuits: netlist, holder]
    R[ZhenRegistry]
  end
  FX[FabX PoD data: tasks, vectors, miners]

  subgraph IX [packages/indexer]
    S[sync: processors, circuits, netlists]
    L[logs: transfers since last read]
    D[creators: deployer of every processor]
    V[verdict engine]
  end
  Core[packages/core: TAP-02 decoder, evaluator, cost, fingerprints]

  P --> S
  C --> S
  C --> L
  F --> D
  FX --> S
  Core --> S
  Core --> V
  S --> DB[(SQLite snapshot)]
  L --> DB
  D --> DB
  DB --> V
  V --> Web[apps/web: app, verdict pages, API]
  Web -- signed verdict --> R
```

1. **`packages/core`** decodes TAP-02 netlists, evaluates them bit-sliced, computes FabX's PoD cost
   (`C = A · max(d, 1)³`, `A = NAND + 6 · LATCH`) and a behaviour fingerprint from the truth table (exhaustive for
   small circuits, sampled for large ones).
2. **`packages/indexer`** reads every processor and circuit from the TapeOut factory over public RPC, joins FabX's
   PoD tasks, test vectors and miner records, runs every revealed design against FabX's vectors, scans transfers
   forward to keep holders current, and finds each processor's deployer. Everything lands in one SQLite file.
3. **The verdict engine** turns a subject into findings and a `verdictHash` over the codes, severities and data.
4. **`apps/web`** serves the app, the verdict pages and the API from a read-only snapshot of that database, and
   signs badge verdicts with an EIP-712 key.
5. **`contracts/ZhenRegistry`** records badges on X Layer after checking the signature, the fee, the seller and,
   for a circuit, the live `ownerOf`.

More detail: [docs/architecture.md](docs/architecture.md).

## On X Layer

| Contract | Address |
|---|---|
| ZhenRegistry (badges) | [`0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819`](https://www.okx.com/web3/explorer/xlayer/address/0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819) |
| TapeOut processor factory (read) | [`0x1f09daefa827f02cbb40967cc91b259763760761`](https://www.okx.com/web3/explorer/xlayer/address/0x1f09daefa827f02cbb40967cc91b259763760761) |
| FabX PoD processor, FAB-Genisis (read) | [`0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6`](https://www.okx.com/web3/explorer/xlayer/address/0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6) |

The badge fee is whatever the registry's `fee()` returns, and the site reads it live: 0 (free, gas only) during the launch period, set with `contracts/scripts/set-fee.mjs`. Deployment record and runbook: [contracts/DEPLOY.md](contracts/DEPLOY.md).

## Check API

```bash
curl "https://usezhen.xyz/api/v1/check?name=1961.2.323"
curl "https://usezhen.xyz/api/v1/check?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6&id=1961"
curl "https://usezhen.xyz/api/v1/check?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6"
curl "https://usezhen.xyz/api/v1/check?netlistId=<32-byte hash>&cost=351"
curl "https://usezhen.xyz/api/v1/badge/svg?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6&id=1961"
```

```json
{
  "ok": true,
  "verdict": {
    "subject": { "kind": "circuit", "processor": "0x87bf…f9a6", "id": 1961 },
    "level": "danger",
    "checkedAtBlock": 76405593,
    "findings": [
      { "code": "COPY_OF_EARLIER", "severity": "danger", "title": "Copy of circuit #1648, taped out earlier", "detail": "…", "data": {} }
    ],
    "verdictHash": "0x…"
  }
}
```

Errors return `{ "ok": false, "error": "…" }` with status 400 (bad input), 404 (not in the index) or 500. Full
reference: [docs/api.md](docs/api.md).

## Run it

Requires Node.js 22.13 or later (for `node:sqlite`).

```bash
npm install
npm run build                      # core, indexer, web, contracts
npm test                           # core, indexer and contract tests

# Build or refresh the index from X Layer (public RPC; the first run takes a while)
npm run refresh                    # sync, transfers, deployers, snapshot, checks, tests

# Run the app on the snapshot
npm run dev -w @zhen/web           # http://localhost:3000
```

The refresh writes `data/zhen.db` (the working index) and `apps/web/data/zhen.db` (the read-only snapshot the app
serves).

| Variable | Used by | Purpose |
|---|---|---|
| `ZHEN_RPC` | indexer, web | X Layer RPC URL (default `https://rpc.xlayer.tech`) |
| `ZHEN_DB` | web | Path to the snapshot (default `apps/web/data/zhen.db`) |
| `ZHEN_SITE_URL` | web | Public origin for absolute link-preview URLs |
| `ZHEN_SIGNER_KEY` | web | Badge signing; without it the badge button stays hidden. See [contracts/DEPLOY.md](contracts/DEPLOY.md) |
| `ZHEN_REGISTRY_ADDRESS` | web | Optional; defaults to the deployed ZhenRegistry |

## Repository

```
apps/web            Next.js app: landing, app (overview, processors, PoD tasks, check), verdict pages, API
packages/core       TAP-02 decoding, canvas compilation, evaluation, PoD cost, behaviour fingerprints
packages/indexer    X Layer and FabX indexer, SQLite schema, verdict engine, CLI (zhen-index)
contracts           ZhenRegistry (Solidity, Hardhat 3, viem), tests and Ignition deployment
deweb               Standalone zero-backend X Layer DeWEB reader for TapeKit SiteRegistry
docs                Architecture, claims policy, API reference
```

## Tests

| Package | Tests |
|---|---|
| `packages/core` | 40, plus 9 live-chain tests skipped offline |
| `packages/indexer` | 26, including the claims policy and Chinese finding text |
| `contracts` | 19, including the badge button's transaction against the contract |

CI runs type checks and all tests on every push and pull request.

## Security

Please report vulnerabilities privately. See [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE). Third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Zhen is an independent project built for X Layer TapeOut Accelerate. It is not affiliated with TapeOut, FabX or OKX.

# Changelog

All notable changes to Zhen. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- The app: a sidebar frame separate from the landing page, with Overview, Processors, PoD tasks and Check.
- PoD tasks: every FabX task's revealed designs ranked by cost, as the verdict engine ranks them.
- Address pages: what an address holds and which processors it deployed.
- Verdict pages for every circuit, processor and netlist, with link previews; `/check` redirects to them.
- Deployers for every processor, and holders kept current by a forward transfer scan (`npm run refresh`).
- `ZhenRegistry` deployed on X Layer mainnet at `0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819`.
- Badge signing endpoint with EIP-712 verdicts and a live holder check.
- Claims policy and a test that fails on overclaiming copy.

### Fixed
- `nextId()` on TapeOut processors returns the last minted id, not the next free one. The indexer missed each
  processor's newest circuit and the first-taper lookup found the wrong block.
- Hidden findings are stripped on the server for the API as well as pages.

## [0.1.0]

### Added
- `packages/core`: TAP-02 decoder, bit-sliced evaluator, REF closure loader, PoD cost and behaviour fingerprints.
- `packages/indexer`: SQLite index of every X Layer processor and circuit, FabX PoD data and the verdict engine.
- `contracts`: `ZhenRegistry` with EIP-712 signed verdicts.
- `apps/web`: the first check page on the index snapshot.

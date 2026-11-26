# Zhen DeWEB Reader (`deweb/index.html`)

A standalone, zero-backend, single-file X Layer reader for TapeOut processors, `netlistId` hashes, and `ZhenRegistry` seller badges.

## Why It Exists
X Layer DeWEB (`SiteRegistry` at `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6`, chain 196) hosts dApp frontends directly on-chain with SHA-256 byte-level verification via the Tape DeWEB browser extension. `deweb/index.html` has **zero external scripts, zero stylesheets, and zero backend API dependencies**:
- Resolves TapeOut dot-names (`1961.2.323`) directly via `ProcessorFactory.cpuAt(idx)` (`0x1f09daefa827f02cbb40967cc91b259763760761`).
- Reads `circuitInfo`, `netlist`, `ownerOf`, and `ZhenRegistry.badgeOf` / `isVerified` / `fee` directly from `https://rpc.xlayer.tech`.
- Computes `netlistId = keccak256(uint32 nIn || uint32 nOut || netlist)` locally via an embedded pure-JS Keccak-256 implementation.
- Supports English and Chinese (`EN / 中文` toggle).

## Validate & Bundle
Run from `zhen/` (or repo root):
```bash
node zhen/deweb/bundle-deweb.mjs
```
Current payload:
- Source: `zhen/deweb/index.html`
- Web mirror: `zhen/apps/web/public/deweb/index.html` (`https://usezhen.xyz/deweb/index.html`)
- Size: `15,544` bytes
- SHA-256: `0xea2245002f4e82caead6827b77f04e2b4c2959686a6779e246a2f3bfb0401485`

## Publish on X Layer DeWEB (`SiteRegistry`)
1. Run `node zhen/deweb/bundle-deweb.mjs` to confirm the exact byte length and SHA-256 digest.
2. Open **TapeCode** or **TapeKit** connected to X Layer (Chain ID `196`), select **Deploy to DeWEB (`SiteRegistry` `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6`)**, and upload `zhen/deweb/index.html`.
3. Verify the stored SHA-256 on `SiteRegistry` matches `0xea2245002f4e82caead6827b77f04e2b4c2959686a6779e246a2f3bfb0401485`, and paste the resulting DeWEB URL + transaction hash into the hackathon submission form.

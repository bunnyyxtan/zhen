# Deploying ZhenRegistry to X Layer

## Deployed (2026-11-18)

| | |
|---|---|
| Network | X Layer mainnet, chain 196 |
| ZhenRegistry | `0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819` |
| Owner | `0x0b81DB635aC8ef39C470fB7431655A8d79BdB82c` (the deployer wallet) |
| Signer | `0xf293520D4427E6E937E8b1C206b8ACBe26a3f045` (a wallet used only for Zhen badges) |
| Fee | 0.001 OKB at deploy; changed by the owner with `node --env-file=.env scripts/set-fee.mjs <OKB> [--send]` |

Checked after deploy with `node scripts/verify-deploy.mjs <address>`: the owner, signer and fee read back as set, and `circuitSubject` matches the web API's. Ignition's record is in `ignition/deployments/chain-196`.

Keep deployer and signer private keys strictly in untracked local environment files or encrypted Hardhat keystores (`XLAYER_DEPLOYER_KEY`), inject `ZHEN_SIGNER_KEY` only via host secret settings, and never commit or paste private keys.

## How it was deployed

No private key is ever written to this repo or shown to anyone. `node scripts/deploy-preflight.mjs` checks `.env` and writes `ignition/parameters.json`; then `node --env-file=.env ../node_modules/hardhat/dist/src/cli.js ignition deploy ignition/modules/ZhenRegistry.ts --network xlayer --parameters ignition/parameters.json`. The older keystore steps below also work.

## Before you start

You need three addresses:

| Role | What it is | Recommendation |
|---|---|---|
| Owner | Can revoke badges, rotate the signer, change the fee and withdraw fees. Transfers are two-step and ownership can't be renounced. | Your main wallet (an OKX Wallet address you control). |
| Signer | The key the Zhen API uses to sign verdicts. | A **new wallet used only for this**. Its key will sit on the server as a secret. If it leaks, rotate it with `setSigner`. |
| Deployer | Pays the gas for the deploy transaction. | Any wallet with a little OKB. It can be the owner. |

You also need to choose the badge fee, in wei of OKB (1 OKB = 10^18 wei). For example, `1000000000000000` is 0.001 OKB.

## Steps

Run these from `zhen/contracts`.

1. Store the RPC URL and the deployer key in Hardhat's encrypted keystore. Each command asks for a keystore password, then the value.

   ```bash
   npx hardhat keystore set XLAYER_RPC_URL
   ```
   Enter `https://rpc.xlayer.tech` when asked for the value.

   ```bash
   npx hardhat keystore set XLAYER_DEPLOYER_KEY
   ```
   Enter the deployer wallet's private key, typed or pasted only into this prompt.

2. Copy the parameters file and fill in your addresses and fee:

   ```bash
   cp ignition/parameters.example.json ignition/parameters.json
   ```
   Edit `owner`, `signer` and `fee`. Keep the `n` at the end of the fee (for example `"1000000000000000n"`).

3. Rehearse on the local in-process network. This spends nothing:

   ```bash
   npx hardhat ignition deploy ignition/modules/ZhenRegistry.ts --parameters ignition/parameters.json
   ```

4. Deploy to X Layer. This spends OKB for gas:

   ```bash
   npx hardhat ignition deploy ignition/modules/ZhenRegistry.ts --network xlayer --parameters ignition/parameters.json
   ```

5. Send the deployed address back here. It goes into the hackathon form and the web app.

## After deploy: turn on badge signing

The web app's signing endpoint is `POST /api/v1/badge/sign` (`apps/web/app/api/v1/badge/sign/route.ts`). It:

- signs only for the current holder of a circuit (`ownerOf`, read live at the latest block), or the recorded deployer of a processor;
- never signs a `danger` verdict or a bare netlist;
- uses a fresh random 256-bit nonce every time;
- uses a 15-minute deadline;
- answers `503 Badges are not open yet` until both settings below exist.

Set these as server environment variables on the host (Cloudflare: `wrangler secret put NAME`, see cloudflare/README.md). Never put them in the repo or the browser:

| Variable | Value |
|---|---|
| `ZHEN_SIGNER_KEY` | The private key of the signer wallet you chose at deploy. You paste it into the host's secret settings yourself. |
| `ZHEN_REGISTRY_ADDRESS` | Optional: the site defaults to the deployed ZhenRegistry. |
| `ZHEN_RPC` | Optional. An X Layer RPC URL; defaults to `https://rpc.xlayer.tech`. |
| `ZHEN_SITE_URL` | The site's public origin, for share-image links. |

Check it after deploy with `node apps/web/scripts/badge-smoke.mjs <site url> <signer address>`.

How a circuit badge works onchain:

- The response carries `attest: { processor, id }`. The seller calls `attest(verdict, signature, processor, id)`; for a processor badge both are zero.
- `attest` checks the processor's live `ownerOf(id)` against the caller, so a seller who sold the circuit after getting a signature is refused (`NotHolder`).
- `isVerified` turns false as soon as the circuit changes hands. A badge never carries over to a buyer; the new holder records a fresh one (and pays the fee), at the same checked block or newer.

Limits today:

- Processor badges need the deployer in the index. The index has it for every processor in the snapshot (`zhen-index creators` fills new ones from the creation block's transaction sender). A processor badge trusts the indexed deployer; it has no onchain holder check.
- The rate limit lives in server memory, keyed on `x-forwarded-for`. On serverless hosting it does little.

## Security review (2026-11-18)

Fixed before deploy:

- **HIGH:** `attest` could overwrite a revoked badge. Revoked badges now stay revoked.
- **HIGH:** an older verdict could replace a newer one. Only a strictly newer check can replace a badge.
- **LOW:** `renounceOwnership` is disabled.
- **LOW:** a future `checkedAtBlock` is rejected.

Accepted, with the reason:

- **The fee must be exact.** If the owner changes the fee while a seller's transaction is pending, that transaction reverts and the seller loses only gas.
- **Nonces are tracked per seller.** The API must never reuse one.

## Security review of the signing endpoint (2026-11-18)

Fixed before deploy:

- **HIGH:** a badge outlived a sale and blocked the buyer. `attest` now takes the circuit's `processor` and `id`, checks the live `ownerOf`, and `isVerified` is false once the circuit changes hands. A new holder may badge at the same checked block.
- **HIGH:** a seller could sell after getting a signature and still record the badge. The live holder check in `attest` refuses it.
- **MEDIUM:** `holderOf` now gives the processor a fixed 50,000 gas and reads only 32 bytes back, so a hostile processor cannot make `isVerified` expensive.
- **MEDIUM:** the RPC URL must be https, the request body is capped at 2 KB, and the rate-limit map is bounded.

Accepted, with the reason:

- **Badges can return.** If a circuit is sold and bought back, the earlier holder's badge counts again, with its old `checkedAtBlock`. Readers should compare that block with the chain head.
- **Processor badges trust the index.** The deployer comes from the snapshot; there is no onchain holder check for processors.
- **The `attest` ABI changed** (two new arguments, two new trailing `Badge` fields). Nothing was deployed with the old one.

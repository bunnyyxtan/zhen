# Deploying ZhenRegistry to X Layer

You run these steps yourself. No private key is ever written to this repo or shown to anyone.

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

## After deploy (done in this repo)

The web app gets the signing endpoint, which:

- signs only for the current holder of a circuit (`ownerOf`), or the deployer of a processor;
- never signs a `danger` verdict;
- uses a fresh nonce every time;
- uses a short deadline, about 15 minutes.

The signer key is held as a server environment secret, never in the browser or the repo.

## Security review (2026-11-18)

Fixed before deploy:

- **HIGH:** `attest` could overwrite a revoked badge. Revoked badges now stay revoked.
- **HIGH:** an older verdict could replace a newer one. Only a strictly newer check can replace a badge.
- **LOW:** `renounceOwnership` is disabled.
- **LOW:** a future `checkedAtBlock` is rejected.

Accepted, with the reason:

- **The fee must be exact.** If the owner changes the fee while a seller's transaction is pending, that transaction reverts and the seller loses only gas.
- **Nonces are tracked per seller.** The API must never reuse one.

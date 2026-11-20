# Security policy

## Reporting a vulnerability

Report vulnerabilities privately through GitHub's
[private vulnerability reporting](https://github.com/bunnyyxtan/zhen/security/advisories/new) on this repository.
Please do not open a public issue, pull request or discussion for a security problem.

Include what you found, how to reproduce it and what an attacker could do with it. You will get an acknowledgement
within 72 hours and a status update within 7 days.

## In scope

- `ZhenRegistry` on X Layer (`0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819`): signature checks, fees, badge ownership,
  revocation and withdrawals.
- The badge signing endpoint (`POST /api/v1/badge/sign`) and its signer key handling.
- The check API and the web app: injection, data exposure, request forgery.
- The indexer, where wrong data could produce a wrong verdict.

## Out of scope

- The TapeOut contracts and FabX's systems. Report those to their owners.
- Findings that need a compromised machine, browser or wallet.
- Rate limiting of the public read API.

## How Zhen handles keys

The badge signer key and the deployer key are never committed. They live in environment variables and gitignored
files only. `ZhenRegistry` binds every signature to the chain, the contract, the seller, a one-time nonce and a
deadline, and the owner can rotate the signer and revoke badges.

## Disclosure

Zhen also finds weaknesses in other projects' public data. Those are reported privately to the project concerned
before Zhen shows them publicly.

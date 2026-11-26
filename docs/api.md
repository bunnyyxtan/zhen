# Zhen API

Three endpoints. Verdict reads come from the index snapshot and say which X Layer block they were read at. Base URL: `https://usezhen.xyz`.

## `GET /api/v1/check`

Check a circuit, a processor or a netlist.

| Query | Meaning |
|---|---|
| `name=1961.2.323` | A TapeOut circuit name: circuit id, `2` (X Layer), processor index. |
| `processor=0x…&id=1961` | A circuit by processor address and id. Addresses are case-insensitive. |
| `processor=0x…` | A processor. |
| `netlistId=0x…` (32 bytes), optional `fpHash=0x…`, `cost=<int>` | A netlist that may not be taped out yet, with its behaviour fingerprint and claimed PoD cost. |

### `200`

```json
{
  "ok": true,
  "verdict": {
    "subject": { "kind": "circuit", "processor": "0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6", "id": 1961 },
    "level": "caution",
    "checkedAtBlock": 76911650,
    "findings": [
      {
        "code": "DUPLICATE",
        "severity": "caution",
        "title": "Duplicate of circuit #1648, taped out earlier",
        "detail": "Origin on this processor is #1648. …",
        "data": { "originId": 1648, "firstId": 1648, "circuits": 1532, "wallets": 55 }
      }
    ],
    "verdictHash": "0x…"
  },
  "live": false,
  "limits": {
    "chainId": 196,
    "checkedAtBlock": 76911650,
    "unseen": [
      "Designs still sealed in unrevealed FabX commit-reveal commitments are not visible until revealed.",
      "Off-chain netlists and circuits on other chains are outside scope."
    ]
  }
}
```

- `level` is the most severe finding: `danger` (Issues found), `caution` (Worth a closer look) or `clear` (No issues
  found in these checks).
- `severity` per finding is `danger`, `caution` or `info`.
- `verdictHash` is the keccak-256 of the canonical verdict (version, subject, level, block, and each finding's code,
  severity and data). It is what a badge signs; wording changes do not change it.
- `checkedAtBlock` is the block the index was read at. Compare it with the chain head before relying on an old
  answer.

### Errors

`{ "ok": false, "error": "<message>" }` with:

| Status | When |
|---|---|
| `400` | The query is not one of the forms above. |
| `404` | The subject is not in the index (for example, created after the snapshot). |
| `500` | The check failed. |

## `POST /api/v1/badge/sign`

Ask Zhen to sign a verdict that a seller then records in `ZhenRegistry` with `attest`.

### Body

```json
{ "seller": "0x…", "name": "1961.2.323" }
```

or `{ "seller": "0x…", "processor": "0x…", "id": 1961 }` for a circuit, or `{ "seller": "0x…", "processor": "0x…" }`
for a processor. The body must be under 2 KB.

### Rules

- A verdict with issues (`danger`) is never signed.
- A circuit badge is signed only for its current holder, read live from the processor's `ownerOf`.
- A processor badge is signed only for its deployer.

### `200`

```json
{
  "ok": true,
  "chainId": 196,
  "registry": "0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819",
  "verdict": {
    "subject": "0x…",
    "kind": 1,
    "verdictHash": "0x…",
    "level": 0,
    "checkedAtBlock": "76405593",
    "seller": "0x…",
    "nonce": "…",
    "deadline": "…"
  },
  "signature": "0x…",
  "attest": { "processor": "0x…", "id": "1961" }
}
```

`kind` is `1` circuit, `3` processor. `level` is `0` clear, `1` caution. Pass `verdict`, `signature`, and
`attest.processor` and `attest.id` to `ZhenRegistry.attest` with the fee (read it from `fee()`; 0 during the launch period) before `deadline`.

### Errors

| Status | When |
|---|---|
| `400` | Bad JSON, bad address or subject, or a bare netlist. |
| `403` | The seller is not the circuit's holder or the processor's deployer. |
| `404` | The subject is not in the index. |
| `413` | The body is too large. |
| `422` | The verdict has issues, or the processor's deployer is not indexed. |
| `429` | Too many requests from one address; try again in a minute. |
| `502` | The live holder could not be read from X Layer. |
| `503` | Badge signing is not configured on this deployment. |

## `GET /api/v1/badge/svg`

Live SVG shield showing a subject's `ZhenRegistry` badge status on X Layer (`60s` cache).

- `GET /api/v1/badge/svg?processor=0x…&id=1961` for a circuit badge
- `GET /api/v1/badge/svg?processor=0x…` for a processor badge

Returns `image/svg+xml` (`200`) or `400` on invalid parameters.

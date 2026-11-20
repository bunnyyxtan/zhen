# Contributing to Zhen

Thanks for helping. Zhen is small and opinionated; this page says how it is put together and what a change needs.

## Setup

```bash
npm install
npm run build
npm test
```

Node.js 22.13 or later. To work on the app you need an index snapshot: run `npm run refresh` once (it reads X Layer
over public RPC), then `npm run dev -w @zhen/web`.

## Layout

| Path | What lives there |
|---|---|
| `packages/core` | TAP-02 decoding, evaluation, PoD cost, fingerprints. Pure functions, no I/O. |
| `packages/indexer` | RPC client, sync, log scan, SQLite schema and migrations, the verdict engine, the `zhen-index` CLI. |
| `apps/web` | Next.js App Router. `app/(marketing)` is the landing page, `app/(app)` the app, `app/api` the API. |
| `contracts` | `ZhenRegistry` and its tests. |
| `docs` | Architecture, claims policy, API reference. |

## Rules a change must follow

1. **Claim only what public chain data shows.** Read [docs/claims.md](docs/claims.md) before changing any text a
   user sees. `packages/indexer/test/claims.test.ts` fails on overclaiming words; add any new page to its list.
2. **The web app never calls the chain at request time** except to read a live holder for badge signing. Pages read
   the snapshot.
3. **Hidden findings are removed on the server** in `apps/web/lib/public-verdict.ts`, for pages and the API alike.
4. **A bug fix comes with a test that fails without it.**
5. **Landing and app stay separate.** Marketing links belong in `SiteChrome.tsx`, app navigation in `SideNav.tsx`.

## Before you open a pull request

```bash
npm run typecheck
npm test
```

Use [Conventional Commits](https://www.conventionalcommits.org): `feat:`, `fix:`, `docs:`, `test:`, `chore:`,
`refactor:`, `perf:`, `ci:`. Explain why in the body, not only what.

## Reporting a security issue

Do not open a public issue. See [SECURITY.md](SECURITY.md).

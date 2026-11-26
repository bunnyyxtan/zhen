import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { siteBaseUrl } from '@/lib/share'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function GET(): Promise<Response> {
  const origin = siteBaseUrl()
  const body = `# Zhen

> Provenance and risk verification layer for TapeOut circuits and processors on X Layer (Chain ID 196).

Zhen traces every taped-out netlist back to its public on-chain origin, separates PoD reference-cost designs and common starter templates from duplicates, checks FabX Proof-of-Design (PoD) tie-loss risk, and verifies processor deployers. Every response includes the X Layer block height (\`checkedAtBlock\`), a canonical \`verdictHash\`, and explicit scope limits.

## Endpoints

- \`GET ${origin}/api/v1/check?name=1056.2.323\` — Check by TapeOut dot-name (\`<circuitId>.2.<processorIdx>\`)
- \`GET ${origin}/api/v1/check?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6&id=80\` — Check by processor + circuit ID
- \`GET ${origin}/api/v1/check?processor=0x00586a4c37039acbfc6ac135cadd49367abf390a\` — Check a processor and deployer identity
- \`GET ${origin}/api/v1/check?netlistId=0x...&fpHash=0x...&cost=351\` — Check an untaped netlist hash without uploading raw bytes
- \`GET ${origin}/api/v1/watch?targets=80.2.323,1056.2.323,task:100&format=json\` — Watchlist alerts feed (\`format=json\` or \`format=rss\`)
- \`GET ${origin}/api/v1/badge/svg?processor=0x...&id=80\` — Live SVG status shield from \`ZhenRegistry\`
- \`GET ${origin}/openapi.json\` — OpenAPI 3.1.0 schema
- \`GET ${origin}/.well-known/agent.json\` — Machine capability manifest (CORS enabled)

## Provenance Labels

- \`ORIGIN\` (\`info\`, \`level: clear\`): First public tape-out of this netlist on X Layer.
- \`REFERENCE_DESIGN\` (\`info\`, \`level: clear\`): Passing PoD design running at the task's published reference cost (\`C = Cref\`).
- \`COMMON_TEMPLATE\` (\`info\`, \`level: clear\`): Starter or reference circuit shared across >= 10 wallets and >= 2 processors (or outside PoD).
- \`DUPLICATE\` (\`caution\`): Matches an earlier origin circuit (\`data.originProcessor\`, \`data.originId\`, \`data.top2WalletSharePct\`).
- \`POD_TIE_LOST\` / \`POD_NOT_BEST\` / \`POD_FAILS_VECTORS\` (\`caution\`): FabX PoD economic warnings (equal-cost earlier tie, higher cost, or failing vectors).
- \`IMPERSONATES_KNOWN\` (\`danger\`): Reserved strictly for processors reusing a known name (\`FAB-Genisis\`) from a different deployer wallet.

## Epistemic Limits (What Zhen Cannot See)

- FabX PoD miners submit sealed \`commitDesign\` hashes before revealing. Unrevealed commitments cannot be checked until revealed on-chain.
- Off-chain designs and circuits on non-X Layer chains are outside scope.

## Contracts & Source

- Chain: X Layer mainnet (\`eip155:196\`)
- \`ZhenRegistry\`: \`0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819\`
- \`ProcessorFactory\`: \`0x1f09daefa827f02cbb40967cc91b259763760761\`
- \`FAB-Genisis\`: \`0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6\`
- Source & MIT library (\`@zhen/core\`): https://github.com/bunnyyxtan/zhen
`
  return new Response(body, {
    headers: { ...MACHINE_CORS_HEADERS, 'content-type': 'text/plain; charset=utf-8' },
  })
}

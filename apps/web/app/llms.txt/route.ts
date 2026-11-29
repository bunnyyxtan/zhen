import { anchorConfig } from '@/lib/anchor-chain'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { getLaunchSwitch, pricingHeadline, pricingMode } from '@/lib/launch-switch'
import { PRICING, activeTokenAsset } from '@/lib/pricing'
import { siteBaseUrl } from '@/lib/share'
import { siteLink, X_HANDLE, X_URL } from '@/lib/hosts'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function GET(): Promise<Response> {
  const origin = siteBaseUrl()
  const asset = activeTokenAsset()
  const sw = await getLaunchSwitch()
  // Only described once a ZhenAnchor is configured (ZHEN_ANCHOR_ADDRESS).
  const anchor = anchorConfig()
  const anchorSection = anchor
    ? `
## Verify a verdict yourself (Merkle anchoring)

- Each index snapshot has a Merkle root over the public verdict of every circuit and processor. Roots are posted to \`ZhenAnchor\` (\`${anchor.address}\`, eip155:${anchor.chainId}) with \`anchor(root, snapshotBlock)\`. Every posted root stays readable with \`rootAt(snapshotBlock)\`.
- \`GET ${origin}/api/v1/check\` adds \`proof\` (\`subjectId\`, \`verdictHash\`, \`leaf\`, sibling hashes, \`root\`, \`snapshotBlock\`) and \`anchor\` (\`anchored\`, \`snapshotBlock\`, \`latestAnchoredBlock\`) when the verdict is in the snapshot's tree.
- Leaf: \`keccak256(0x00 || subjectId || verdictHash)\`. Node: \`keccak256(0x01 || min(a,b) || max(a,b))\`. \`proof.verdictHash\` is the public proof hash: it hashes the public verdict (scheme \`zhen-merkle-v2\`: each finding's code, severity, title, detail and data), so you can recompute it from the response. It differs from the top-level engine \`verdictHash\`, which is a v1 hash over every finding Zhen computed; recompute the public proof hash to verify.
- \`anchor.anchored\` is false for a snapshot whose root has not been posted yet; compare \`latestAnchoredBlock\`. A proof saved from an anchored snapshot keeps verifying against \`rootAt(snapshotBlock)\`.
- Format and a copy-paste check: ${siteLink('en', '/docs/api')}#s5
`
    : ''
  const body = `# Zhen

> Provenance and risk verification layer for TapeOut circuits and processors on X Layer (Chain ID 196). Official account on X: ${X_URL} (${X_HANDLE}).

Zhen traces every taped-out netlist back to its public on-chain origin, separates PoD reference-cost designs and common starter templates from duplicates, checks FabX Proof-of-Design (PoD) tie-loss risk, and verifies processor deployers. Every response includes the X Layer block height (\`checkedAtBlock\`), an engine \`verdictHash\` (the v1 hash that badges and receipts sign), and explicit scope limits.

## Pricing & x402 Agent Payments

- Status: ${pricingMode(sw) === 'all-paid' ? `Active on ${asset.network}` : pricingHeadline(pricingMode(sw), (en) => en)}
- Web UI & verdict pages: ${PRICING.humanWeb} for humans
- \`GET ${origin}/api/v1/check\`: ${sw.paymentsEnabled ? `${PRICING.freeDailyChecks} free checks/day per IP or \`X-Wallet-Address\`, then $${PRICING.standardCheckUsd} ${PRICING.tokenSymbol} (${PRICING.standardCheckAmount} base units) via OKX x402 on \`${asset.network}\` (\`${asset.address}\`)` : 'free, no payment needed'}
- \`GET ${origin}/api/v1/deep-check\`: ${pricingMode(sw) === 'free' ? 'free right now; priced at' : 'pay'} $${PRICING.deepCheckUsd} ${PRICING.tokenSymbol} (${PRICING.deepCheckAmount} base units) via OKX x402 on \`${asset.network}\` (\`${asset.address}\`) for live \`ownerOf\`, badge check, and EIP-712 signed receipt
- Seller badges (\`ZhenRegistry\`): First ${PRICING.freeBadgesCap} badges free (gas only), then ${PRICING.badgeFeeAfterCapOkb} OKB
- Watchlist alerts: Free within caps (${PRICING.freeTelegramWatchesPerChat} watches/Telegram chat, ${PRICING.freeWebhooksPerAddress} signed webhooks/address, open RSS/JSON feed); ${PRICING.alertsStatus}

## Endpoints

- \`GET ${origin}/api/v1/check?name=1056.2.323\` — Check by TapeOut dot-name (\`<circuitId>.2.<processorIdx>\`)
- \`GET ${origin}/api/v1/deep-check?name=1056.2.323\` — Live-verified provenance check + EIP-712 signed receipt
- \`GET ${origin}/api/v1/check?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6&id=80\` — Check by processor + circuit ID
- \`GET ${origin}/api/v1/check?processor=0x00586a4c37039acbfc6ac135cadd49367abf390a\` — Check a processor and deployer identity
- \`GET ${origin}/api/v1/check?netlistId=0x...&fpHash=0x...&cost=351\` — Check an untaped netlist hash without uploading raw bytes
- \`GET ${origin}/api/v1/watch?targets=80.2.323,1056.2.323,task:100&format=json\` — Open watchlist alerts feed (\`format=json\` or \`format=rss\`)
- \`POST ${origin}/api/v1/webhooks\` — Register up to ${PRICING.freeWebhooksPerAddress} EIP-712 signed alert webhooks per address (\`ZhenAlertWebhook/1/196\`, headers \`x-zhen-signature\`, \`x-zhen-signer\`, \`x-zhen-body-hash\`, \`x-zhen-timestamp\`, \`x-zhen-event-id\`)
- \`GET ${origin}/api/v1/badge/svg?processor=0x...&id=80\` — Live SVG status shield from \`ZhenRegistry\`
- \`GET ${siteLink('en', '/status')}\` — Live index height and alert sweep heartbeat
- \`GET ${siteLink('en', '/usage')}\` — Public ledger of settled x402 checks and on-chain badges (a live demo ledger until there is real traffic)
- \`GET ${origin}/openapi.json\` — OpenAPI 3.1.0 schema
- \`GET ${origin}/.well-known/agent.json\` — Machine capability manifest (CORS enabled)

## Provenance Labels

- \`ORIGIN\` (\`info\`, \`level: clear\`): First public tape-out of this netlist on X Layer.
- \`REFERENCE_DESIGN\` (\`info\`, \`level: clear\`): Passing PoD design running at the task's published reference cost (\`C = Cref\`).
- \`COMMON_TEMPLATE\` (\`info\`, \`level: clear\`): Starter or reference circuit shared across >= 10 wallets and >= 2 processors (or outside PoD).
- \`OWN_REMINT\` (\`info\`, \`level: clear\`): The wallet that minted the first public tape-out minted its own design again; not a copy. Decided by the minter, which never changes.
- \`TRIVIAL_DESIGN\` (\`info\`, \`level: clear\`): 4 gates or fewer; too simple for a match to show copying.
- \`ALREADY_TAPED_OUT\` (\`caution\`): Bare netlist bytes you are about to tape out already exist in the X Layer index.
- \`DUPLICATE\` (\`caution\`): A different wallet taped out the same bytes first. Matches an earlier origin circuit (\`data.originProcessor\`, \`data.originId\`, \`data.top2WalletSharePct\`).
- \`SAME_FUNCTION\` (\`info (first design) / caution (later)\`): Different wiring with identical truth table or 16,384-vector behaviour; the earliest design gets \`info\` and later ones get \`caution\`.
- \`POD_LEADER\` (\`info\`): Lowest-cost revealed design passing FabX test vectors for its task.
- \`POD_FAILS_VECTORS\` (\`caution\`): fails FabX's task test vectors. \`POD_TIE_LOST\` / \`POD_NOT_BEST\` (\`info\`): mining notes (equal-cost earlier tie, or a higher cost than the leader); they show as a separate Mining line and never change the provenance level.
- \`IMPERSONATES_KNOWN\` (\`danger\`): A processor or a circuit on it reuses a known processor name (\`FAB-Genisis\`) from a different deployer wallet. The evidence is the deployer, not intent.
- \`NAME_CONTAINS_KNOWN\` (\`caution\`): The processor name contains a known processor name, from a different deployer.
- \`NAME_DEPLOYER_LOOKALIKES\` (\`caution\`): The same deployer also deployed processors that reuse a known name.

${anchorSection}
## Epistemic Limits (What Zhen Cannot See)

- FabX PoD miners submit sealed \`commitDesign\` hashes before revealing. Unrevealed commitments cannot be checked until revealed on-chain.
- Off-chain designs and circuits on non-X Layer chains are outside scope.

## Contracts & Source

- Chain: X Layer mainnet (\`eip155:196\`)
- \`ZhenRegistry\`: \`0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819\`
${anchor ? `- \`ZhenAnchor\`: \`${anchor.address}\`\n` : ''}- \`ProcessorFactory\`: \`0x1f09daefa827f02cbb40967cc91b259763760761\`
- \`FAB-Genisis\`: \`0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6\`
`
  return new Response(body, {
    headers: { ...MACHINE_CORS_HEADERS, 'content-type': 'text/plain; charset=utf-8' },
  })
}

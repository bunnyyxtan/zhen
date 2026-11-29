import { NextResponse } from 'next/server'
import { anchorConfig } from '@/lib/anchor-chain'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { getLaunchSwitch, pricingHeadline, pricingMode } from '@/lib/launch-switch'
import { PRICING, activeTokenAsset } from '@/lib/pricing'
import { siteBaseUrl } from '@/lib/share'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function GET(): Promise<NextResponse> {
  const origin = siteBaseUrl()
  const asset = activeTokenAsset()
  const sw = await getLaunchSwitch()
  const anchor = anchorConfig()
  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'Zhen Provenance API',
      version: '1.0.0',
      description:
        'Deterministic provenance, reference-cost, template, PoD tie-loss risk, and processor deployer checks for TapeOut circuits on X Layer (chain 196).',
      license: { name: 'MIT' },
    },
    servers: [{ url: origin, description: 'Zhen API (X Layer 196)' }],
    'x-zhen-x402': {
      protocol: 'x402',
      version: 2,
      paymentsEnabled: pricingMode(sw) !== 'free',
      mode: pricingMode(sw),
      checkPaid: sw.paymentsEnabled,
      deepCheckPaid: pricingMode(sw) !== 'free',
      launchMode: pricingMode(sw) === 'all-paid' ? 'paid' : pricingHeadline(pricingMode(sw), (en) => en).replace(/\.$/, ''),
      network: asset.network,
      asset: asset.address,
      symbol: asset.symbol,
      ...(sw.paymentsEnabled ? { freeDailyChecks: PRICING.freeDailyChecks, standardCheckUsd: PRICING.standardCheckUsd, standardCheckAmount: PRICING.standardCheckAmount } : {}),
      deepCheckUsd: PRICING.deepCheckUsd,
      deepCheckAmount: PRICING.deepCheckAmount,
    },
    paths: {
      '/api/v1/check': {
        get: {
          operationId: 'checkProvenance',
          summary: sw.paymentsEnabled ? `Check provenance and risk (${PRICING.freeDailyChecks} free/day, then $${PRICING.standardCheckUsd} ${PRICING.tokenSymbol} via x402)` : 'Check provenance and risk (free)',
          parameters: [
            { name: 'name', in: 'query', schema: { type: 'string', example: '1056.2.323' }, description: 'TapeOut dot-name (<id>.2.<processorIdx>).' },
            { name: 'processor', in: 'query', schema: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$' }, description: 'Processor contract address.' },
            { name: 'id', in: 'query', schema: { type: 'integer', minimum: 1 }, description: 'Circuit token ID on the processor.' },
            { name: 'netlistId', in: 'query', schema: { type: 'string', pattern: '^0x[0-9a-fA-F]{64}$' }, description: 'keccak256(uint32 nIn || uint32 nOut || netlist).' },
            { name: 'fpHash', in: 'query', schema: { type: 'string', pattern: '^0x[0-9a-fA-F]{64}$' }, description: 'Optional @zhen/core behaviour fingerprint.' },
            { name: 'cost', in: 'query', schema: { type: 'integer', minimum: 1 }, description: 'Optional FabX PoD cost C.' },
          ],
          responses: {
            '200': {
              description: 'Deterministic verdict with block height, verdictHash, and scope limits.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/CheckResponse' },
                  examples: {
                    duplicate: { value: { query: '?name=1056.2.323', summary: 'DUPLICATE of origin #363 (level: caution)' } },
                    reference: { value: { query: '?name=1961.2.323', summary: 'REFERENCE_DESIGN + POD_REFERENCE_COST (level: clear)' } },
                    originLeader: { value: { query: '?name=80.2.323', summary: 'ORIGIN + POD_LEADER (level: clear)' } },
                    template: { value: { query: '?name=48.2.265', summary: 'COMMON_TEMPLATE (level: clear)' } },
                  },
                },
              },
            },
            '400': { description: 'Invalid query parameters.' },
            '402': { description: sw.paymentsEnabled ? `Payment required via OKX x402 ($${PRICING.standardCheckUsd} ${PRICING.tokenSymbol}) after ${PRICING.freeDailyChecks} free daily checks.` : 'Not returned while /check is free.' },
            '404': { description: 'Subject not found on X Layer or in the snapshot.' },
          },
        },
      },
      '/api/v1/deep-check': {
        get: {
          operationId: 'deepCheckProvenance',
          summary: `Live-verified provenance check with EIP-712 signed receipt ($${PRICING.deepCheckUsd} ${PRICING.tokenSymbol} via x402)`,
          parameters: [
            { name: 'name', in: 'query', schema: { type: 'string', example: '1056.2.323' } },
            { name: 'processor', in: 'query', schema: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$' } },
            { name: 'id', in: 'query', schema: { type: 'integer', minimum: 1 } },
            { name: 'netlistId', in: 'query', schema: { type: 'string', pattern: '^0x[0-9a-fA-F]{64}$' } },
          ],
          responses: {
            '200': { content: { 'application/json': { schema: { $ref: '#/components/schemas/DeepCheckResponse' } } }, description: 'Verdict plus live ownerOf/badge facts (liveFacts.badgeFreshness is stale when today\'s verdict is worse than the badge) and an EIP-712 DeepCheckReceipt signature. Domain: name ZhenDeepCheck, version 1, chainId 196. Struct: subject bytes32, kind uint8 (1 circuit, 2 netlist, 3 processor), verdictHash bytes32, level uint8 (0 clear, 1 caution, 2 danger), checkedAtBlock uint64, liveHeadBlock uint64, currentHolder address, issuedAt uint64.' },
            '402': { content: { 'application/json': { schema: { $ref: '#/components/schemas/PaymentRequired' } } }, description: `Payment required via OKX x402 ($${PRICING.deepCheckUsd} ${PRICING.tokenSymbol}).` },
          },
        },
      },
      '/api/v1/badge/svg': {
        get: {
          operationId: 'badgeSvg',
          summary: 'Render live ZhenRegistry badge status shield as image/svg+xml',
          parameters: [
            { name: 'name', in: 'query', schema: { type: 'string' } },
            { name: 'processor', in: 'query', schema: { type: 'string' } },
            { name: 'id', in: 'query', schema: { type: 'integer', minimum: 1 } },
          ],
          responses: {
            '200': { description: 'SVG status shield.', content: { 'image/svg+xml': { schema: { type: 'string' } } } },
            '400': { description: 'Invalid subject parameters.' },
          },
        },
      },
      '/api/v1/watch': {
        get: {
          operationId: 'watchFeed',
          summary: 'Check live provenance, PoD rank, and look-alike alerts for a watchlist as JSON or RSS 2.0 (open, no signup)',
          parameters: [
            { name: 'targets', in: 'query', schema: { type: 'string', example: '80.2.323,1056.2.323,task:100' }, description: 'Comma-separated targets (dot-name, processor, task:<id>, address:<0x>, name:<norm>).' },
            { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'rss'], default: 'json' }, description: 'Response format.' },
          ],
          responses: {
            '200': { description: 'Watchlist status and self-explaining alert feed (JSON or RSS 2.0 XML).' },
          },
        },
      },
      '/api/v1/webhooks': {
        get: {
          operationId: 'listWebhooks',
          summary: `List registered webhooks for ?ownerAddress=0x... (cap ${PRICING.freeWebhooksPerAddress}/address) or inspect delivery logs for ?id=wh_...`,
          parameters: [
            { name: 'ownerAddress', in: 'query', schema: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$' } },
            { name: 'id', in: 'query', schema: { type: 'string' }, description: 'Webhook ID (requires Authorization: Bearer <manageToken>).' },
          ],
          responses: {
            '200': { description: 'Webhook list or delivery log.' },
          },
        },
        post: {
          operationId: 'registerWebhook',
          summary: `Register an EIP-712 signed alert webhook (free up to ${PRICING.freeWebhooksPerAddress} per address; ${PRICING.alertsStatus})`,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['ownerAddress', 'url', 'targets'],
                  properties: {
                    ownerAddress: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$' },
                    url: { type: 'string', format: 'uri' },
                    targets: { type: 'array', items: { type: 'string' }, maxItems: 20 },
                    label: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Registered webhook, one-time manageToken, and ZhenAlertWebhook/1/196 signature spec.' },
            '429': { description: 'Rate limit or 3-webhook-per-address cap reached.' },
          },
        },
        delete: {
          operationId: 'deleteWebhook',
          summary: 'Delete a registered webhook (?id=wh_... with Bearer manageToken)',
          parameters: [{ name: 'id', in: 'query', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Webhook deleted.' },
          },
        },
      },
    },
    components: {
      schemas: {
        Finding: {
          type: 'object',
          required: ['code', 'severity', 'title', 'detail', 'data'],
          properties: {
            code: {
              type: 'string',
              enum: [
                'ORIGIN',
                'REFERENCE_DESIGN',
                'COMMON_TEMPLATE',
                'DUPLICATE',
                'OWN_REMINT',
                'TRIVIAL_DESIGN',
                'ALREADY_TAPED_OUT',
                'NO_MATCH',
                'SAME_FUNCTION',
                'OFFICIAL_PROCESSOR',
                'IMPERSONATES_KNOWN',
                'NAME_SHARED_EARLIER',
                'NAME_CONTAINS_KNOWN',
                'NAME_DEPLOYER_LOOKALIKES',
                'NAME_CLEAR',
                'NAME_SHARED_LATER',
                'SAME_DEPLOYER',
                'NO_CIRCUITS',
                'POD_LEADER',
                'POD_REFERENCE_COST',
                'POD_NOT_BEST',
                'POD_TIE_LOST',
                'POD_FAILS_VECTORS',
                'POD_INELIGIBLE_REF',
              ],
            },
            severity: {
              type: 'string',
              enum: ['info', 'caution', 'danger'],
              description: 'Finding severity. Note: SAME_FUNCTION is info (first design) / caution (later).',
            },
            title: { type: 'string' },
            detail: { type: 'string' },
            data: { type: 'object', additionalProperties: true },
          },
        },
        Verdict: {
          type: 'object',
          required: ['subject', 'level', 'checkedAtBlock', 'findings', 'verdictHash'],
          properties: {
            subject: { type: 'object', additionalProperties: true },
            level: { type: 'string', enum: ['clear', 'caution', 'danger'] },
            checkedAtBlock: { type: 'integer' },
            findings: { type: 'array', items: { $ref: '#/components/schemas/Finding' } },
            verdictHash: { type: 'string', description: 'Engine hash: v1 keccak256 over every finding Zhen computed, signed into badges and receipts. To verify a Merkle proof, recompute the public proof hash (proof.verdictHash, v2) instead.' },
          },
        },
        DeepCheckResponse: {
          type: 'object',
          required: ['ok', 'verdict', 'attestation'],
          properties: {
            ok: { type: 'boolean' },
            verdict: { $ref: '#/components/schemas/Verdict' },
            live: { type: 'boolean' },
            liveFacts: {
              type: 'object',
              properties: {
                liveHeadBlock: { type: 'integer' },
                currentHolder: { type: ['string', 'null'] },
                badgeActive: { type: 'boolean' },
                badgeFreshness: { type: ['string', 'null'], enum: ['fresh', 'stale', null] },
              },
            },
            attestation: {
              type: 'object',
              required: ['domain', 'signer', 'signature', 'message'],
              properties: {
                domain: {
                  type: 'object',
                  properties: { name: { const: 'ZhenDeepCheck' }, version: { const: '1' }, chainId: { const: 196 } },
                },
                signer: { type: 'string' },
                signature: { type: 'string' },
                message: {
                  type: 'object',
                  description: 'DeepCheckReceipt. uint64 fields arrive as decimal strings.',
                  required: ['subject', 'kind', 'verdictHash', 'level', 'checkedAtBlock', 'liveHeadBlock', 'currentHolder', 'issuedAt'],
                  properties: {
                    subject: { type: 'string' },
                    kind: { type: 'integer', enum: [1, 2, 3], description: '1 circuit, 2 netlist, 3 processor' },
                    verdictHash: { type: 'string' },
                    level: { type: 'integer', enum: [0, 1, 2], description: '0 clear, 1 caution, 2 danger' },
                    checkedAtBlock: { type: 'string' },
                    liveHeadBlock: { type: 'string' },
                    currentHolder: { type: 'string' },
                    issuedAt: { type: 'string' },
                  },
                },
              },
            },
            payment: {
              type: 'object',
              description: 'Present on paid calls: what was paid and where to find it.',
              properties: {
                status: { const: 'submitted' },
                amountUsd: { type: 'string' },
                amount: { type: 'string', description: 'Base units (6 decimals).' },
                symbol: { type: 'string' },
                asset: { type: 'string' },
                network: { type: 'string' },
                payer: { type: ['string', 'null'] },
                txHash: { type: ['string', 'null'] },
                explorer: { type: ['string', 'null'] },
              },
            },
            limits: { type: 'object', additionalProperties: true },
          },
        },
        PaymentRequired: {
          type: 'object',
          required: ['ok', 'error', 'price', 'payTo', 'docs'],
          properties: {
            ok: { const: false },
            error: { type: 'string' },
            price: {
              type: 'object',
              properties: {
                usd: { type: 'string' },
                amount: { type: 'string' },
                decimals: { type: 'integer' },
                symbol: { type: 'string' },
                asset: { type: 'string' },
                network: { type: 'string' },
              },
            },
            payTo: { type: ['string', 'null'] },
            scheme: { const: 'exact' },
            how: { type: 'string' },
            docs: { type: 'string' },
          },
        },
        CheckResponse: {
          type: 'object',
          required: ['ok', 'verdict', 'live', 'limits'],
          properties: {
            ok: { type: 'boolean' },
            verdict: { $ref: '#/components/schemas/Verdict' },
            live: { type: 'boolean' },
            limits: {
              type: 'object',
              required: ['chainId', 'checkedAtBlock', 'unseen'],
              properties: {
                chainId: { type: 'integer', const: 196 },
                checkedAtBlock: { type: 'integer' },
                unseen: { type: 'array', items: { type: 'string' } },
              },
            },
            // Present only while a ZhenAnchor is configured, and only for verdicts that are in the snapshot's Merkle tree.
            ...(anchor
              ? {
                  proof: {
                    type: 'object',
                    description:
                      'Merkle inclusion proof (scheme zhen-merkle-v2; v1 proofs from earlier snapshots omit title and detail). Recompute verdictHash from the verdict above (code, severity, title, detail and data of each finding, plus subject, level and checkedAtBlock), then leaf = keccak256(0x00 || subjectId || verdictHash), and fold the sibling hashes with node = keccak256(0x01 || min(a,b) || max(a,b)). The result must equal root.',
                    required: ['scheme', 'snapshotBlock', 'root', 'subjectId', 'verdictHash', 'leaf', 'proof'],
                    properties: {
                      scheme: { type: 'string', enum: ['zhen-merkle-v2', 'zhen-merkle-v1'] },
                      snapshotBlock: { type: 'integer' },
                      root: { type: 'string' },
                      subjectId: { type: 'string' },
                      verdictHash: { type: 'string' },
                      leaf: { type: 'string' },
                      proof: { type: 'array', items: { type: 'string' } },
                    },
                  },
                  anchor: {
                    type: 'object',
                    description: `ZhenAnchor on eip155:${anchor.chainId}. anchored is true when the contract holds this proof's root for snapshotBlock (read rootAt(snapshotBlock)); false when that snapshot's root has not been posted yet.`,
                    required: ['address', 'chainId', 'anchored', 'snapshotBlock', 'latestAnchoredBlock', 'explorer'],
                    properties: {
                      address: { type: 'string' },
                      chainId: { type: 'integer' },
                      anchored: { type: 'boolean' },
                      snapshotBlock: { type: 'integer' },
                      latestAnchoredBlock: { type: ['integer', 'null'] },
                      explorer: { type: 'string' },
                    },
                  },
                }
              : {}),
          },
        },
      },
    },
  }
  return NextResponse.json(spec, { headers: MACHINE_CORS_HEADERS })
}

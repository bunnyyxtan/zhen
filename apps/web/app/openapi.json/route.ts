import { NextResponse } from 'next/server'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { siteOrigin } from '@/lib/share'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function GET(): Promise<NextResponse> {
  const origin = siteOrigin()
  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'Zhen Provenance API',
      version: '1.0.0',
      description:
        'Deterministic provenance, template, PoD tie-loss risk, and processor deployer checks for TapeOut circuits on X Layer (chain 196).',
      license: { name: 'MIT', url: 'https://github.com/bunnyyxtan/zhen/blob/main/LICENSE' },
    },
    servers: [{ url: origin, description: 'Zhen production API (X Layer 196)' }],
    'x-zhen-agent-payment': {
      protocol: 'x402',
      network: 'eip155:196',
      currentTier: 'free-launch',
      note: 'Public read checks are currently free with CORS enabled for autonomous agents and browser frontends.',
    },
    paths: {
      '/api/v1/check': {
        get: {
          operationId: 'checkProvenance',
          summary: 'Check provenance and risk for a TapeOut circuit, processor, or untaped netlist hash',
          parameters: [
            { name: 'name', in: 'query', schema: { type: 'string', example: '1961.2.323' }, description: 'TapeOut dot-name (<id>.2.<processorIdx>).' },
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
                    duplicate: { value: { query: '?name=1961.2.323', summary: 'DUPLICATE of origin #1648 (level: caution)' } },
                    originLeader: { value: { query: '?name=80.2.323', summary: 'ORIGIN + POD_LEADER (level: clear)' } },
                    template: { value: { query: '?name=1.2.2', summary: 'COMMON_TEMPLATE (level: clear)' } },
                  },
                },
              },
            },
            '400': { description: 'Invalid query parameters.' },
            '404': { description: 'Subject not found on X Layer or in the snapshot.' },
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
                'COMMON_TEMPLATE',
                'DUPLICATE',
                'ALREADY_TAPED_OUT',
                'NO_MATCH',
                'SAME_FUNCTION',
                'OFFICIAL_PROCESSOR',
                'IMPERSONATES_KNOWN',
                'NAME_SHARED_EARLIER',
                'NAME_SHARED_LATER',
                'SAME_DEPLOYER',
                'NO_CIRCUITS',
                'POD_LEADER',
                'POD_NOT_BEST',
                'POD_TIE_LOST',
                'POD_FAILS_VECTORS',
                'POD_INELIGIBLE_REF',
              ],
            },
            severity: { type: 'string', enum: ['info', 'caution', 'danger'] },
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
            verdictHash: { type: 'string', description: 'keccak256 of canonical verdict JSON signed by ZhenRegistry.' },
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
          },
        },
      },
    },
  }
  return NextResponse.json(spec, { headers: MACHINE_CORS_HEADERS })
}

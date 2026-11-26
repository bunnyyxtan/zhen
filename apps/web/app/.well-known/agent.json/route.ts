import { NextResponse } from 'next/server'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { REGISTRY_ADDRESS } from '@/lib/registry-abi'
import { siteOrigin } from '@/lib/share'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function GET(): Promise<NextResponse> {
  const origin = siteOrigin()
  return NextResponse.json(
    {
      name: 'Zhen',
      description: 'On-chain provenance, template detection, PoD tie-loss risk, and deployer verification for TapeOut on X Layer.',
      chain: 'eip155:196',
      repository: 'https://github.com/bunnyyxtan/zhen',
      license: 'MIT',
      cors: true,
      dewebCompatible: true,
      openapi: `${origin}/openapi.json`,
      llmsTxt: `${origin}/llms.txt`,
      endpoints: {
        check: `${origin}/api/v1/check`,
        badgeSvg: `${origin}/api/v1/badge/svg`,
      },
      contracts: {
        zhenRegistry: REGISTRY_ADDRESS,
        processorFactory: '0x1f09daefa827f02cbb40967cc91b259763760761',
        fabGenisis: '0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6',
      },
      payment: {
        protocol: 'x402',
        network: 'eip155:196',
        status: 'free-tier-active',
      },
    },
    { headers: MACHINE_CORS_HEADERS },
  )
}

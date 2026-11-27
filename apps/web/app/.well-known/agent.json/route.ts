import { NextResponse } from 'next/server'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { getLaunchSwitch } from '@/lib/launch-switch'
import { PRICING, activeTokenAsset } from '@/lib/pricing'
import { REGISTRY_ADDRESS } from '@/lib/registry-abi'
import { siteBaseUrl } from '@/lib/share'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function GET(): Promise<NextResponse> {
  const origin = siteBaseUrl()
  const asset = activeTokenAsset()
  const sw = await getLaunchSwitch()
  return NextResponse.json(
    {
      name: 'Zhen',
      description: 'On-chain provenance, reference-cost detection, template detection, PoD tie-loss risk, and deployer verification for TapeOut on X Layer.',
      chain: asset.network,
      repository: 'https://github.com/bunnyyxtan/zhen',
      license: 'MIT',
      cors: true,
      dewebCompatible: true,
      openapi: `${origin}/openapi.json`,
      llmsTxt: `${origin}/llms.txt`,
      endpoints: {
        check: `${origin}/api/v1/check`,
        deepCheck: `${origin}/api/v1/deep-check`,
        watch: `${origin}/api/v1/watch`,
        webhooks: `${origin}/api/v1/webhooks`,
        badgeSvg: `${origin}/api/v1/badge/svg`,
        status: `${origin}/status`,
        usage: `${origin}/usage`,
      },
      contracts: {
        zhenRegistry: REGISTRY_ADDRESS,
        processorFactory: '0x1f09daefa827f02cbb40967cc91b259763760761',
        fabGenisis: '0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6',
      },
      payment: {
        protocol: 'x402',
        version: 2,
        paymentsEnabled: sw.paymentsEnabled,
        status: sw.paymentsEnabled ? 'active' : 'Free during launch',
        network: asset.network,
        asset: asset.address,
        symbol: asset.symbol,
        freeDailyChecks: PRICING.freeDailyChecks,
        standardCheckUsd: PRICING.standardCheckUsd,
        deepCheckUsd: PRICING.deepCheckUsd,
        freeBadgesCap: PRICING.freeBadgesCap,
        badgeFeeAfterCapOkb: PRICING.badgeFeeAfterCapOkb,
        freeTelegramWatchesPerChat: PRICING.freeTelegramWatchesPerChat,
        freeWebhooksPerAddress: PRICING.freeWebhooksPerAddress,
        alerts: PRICING.alertsStatus,
        webhookSignature: {
          domain: { name: 'ZhenAlertWebhook', version: '1', chainId: 196 },
          primaryType: 'AlertEvent',
        },
      },
    },
    { headers: MACHINE_CORS_HEADERS },
  )
}

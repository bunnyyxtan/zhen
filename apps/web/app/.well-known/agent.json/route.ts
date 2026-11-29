import { NextResponse } from 'next/server'
import { anchorConfig } from '@/lib/anchor-chain'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { getLaunchSwitch, pricingHeadline, pricingMode } from '@/lib/launch-switch'
import { siteLink, X_HANDLE, X_URL } from '@/lib/hosts'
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
  const anchor = anchorConfig()
  return NextResponse.json(
    {
      name: 'Zhen',
      description: 'On-chain provenance, reference-cost detection, template detection, PoD tie-loss risk, and deployer verification for TapeOut on X Layer.',
      chain: asset.network,
      license: 'MIT',
      social: { x: X_URL, xHandle: X_HANDLE },
      cors: true,
      openapi: `${origin}/openapi.json`,
      llmsTxt: `${origin}/llms.txt`,
      endpoints: {
        check: `${origin}/api/v1/check`,
        deepCheck: `${origin}/api/v1/deep-check`,
        watch: `${origin}/api/v1/watch`,
        webhooks: `${origin}/api/v1/webhooks`,
        badgeSvg: `${origin}/api/v1/badge/svg`,
        status: siteLink('en', '/status'),
        usage: siteLink('en', '/usage'),
      },
      ...(anchor
        ? {
            anchoring: {
              scheme: 'zhen-merkle-v2',
              contract: anchor.address,
              chain: `eip155:${anchor.chainId}`,
              read: 'rootAt(uint64 snapshotBlock) returns (bytes32)',
              proofField: 'proof',
              statusField: 'anchor',
              docs: `${siteLink('en', '/docs/api')}#s5`,
            },
          }
        : {}),
      contracts: {
        zhenRegistry: REGISTRY_ADDRESS,
        ...(anchor ? { zhenAnchor: anchor.address } : {}),
        processorFactory: '0x1f09daefa827f02cbb40967cc91b259763760761',
        fabGenisis: '0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6',
      },
      payment: {
        protocol: 'x402',
        version: 2,
        paymentsEnabled: pricingMode(sw) !== 'free',
        mode: pricingMode(sw),
        checkPaid: sw.paymentsEnabled,
        deepCheckPaid: pricingMode(sw) !== 'free',
        status: pricingMode(sw) === 'all-paid' ? 'active' : pricingHeadline(pricingMode(sw), (en) => en).replace(/\.$/, ''),
        network: asset.network,
        asset: asset.address,
        symbol: asset.symbol,
        ...(sw.paymentsEnabled ? { freeDailyChecks: PRICING.freeDailyChecks, standardCheckUsd: PRICING.standardCheckUsd } : {}),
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

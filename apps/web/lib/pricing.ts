/** Single source of truth for Zhen pricing, x402 asset configs, and free tier caps. */
export type X402Network = 'eip155:196'

export interface TokenAssetConfig {
  readonly network: X402Network
  readonly chainId: number
  readonly name: string
  readonly symbol: string
  readonly decimals: number
  readonly address: `0x${string}`
  readonly extra: { readonly name: string; readonly version: string }
  readonly explorerTxBase: string
}

export const USDT0_ASSETS: Readonly<Record<X402Network, TokenAssetConfig>> = {
  'eip155:196': {
    network: 'eip155:196',
    chainId: 196,
    name: 'X Layer Mainnet',
    symbol: 'USD₮0',
    decimals: 6,
    address: '0x779Ded0c9e1022225f8E0630b35a9b54bE713736',
    extra: { name: 'USD₮0', version: '1' },
    explorerTxBase: 'https://web3.okx.com/explorer/x-layer/tx/',
  },
}

export const PRICING = {
  humanWeb: 'Free',
  freeDailyChecks: 100,
  standardCheckUsd: '0.001',
  standardCheckAmount: '1000',
  deepCheckUsd: '0.002',
  deepCheckAmount: '2000',
  freeBadgesCap: 25,
  badgeFeeAfterCapOkb: '0.001',
  alertsStatus: 'Pro alerts coming soon',
  freeTelegramWatchesPerChat: 10,
  freeWebhooksPerAddress: 3,
  tokenSymbol: 'USD₮0',
} as const

export function activeX402Network(): X402Network {
  return 'eip155:196'
}

export function activeTokenAsset(): TokenAssetConfig {
  return USDT0_ASSETS[activeX402Network()]
}

export function payToAddress(): `0x${string}` | null {
  const raw = process.env.ZHEN_PAY_TO?.trim()
  if (!raw || !/^0x[0-9a-fA-F]{40}$/.test(raw)) return null
  return raw as `0x${string}`
}

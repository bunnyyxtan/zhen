/** Single source of truth for Zhen pricing, x402 asset configs, and free tier caps. */
export type X402Network = 'eip155:1952' | 'eip155:196'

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
  'eip155:1952': {
    network: 'eip155:1952',
    chainId: 1952,
    name: 'X Layer Testnet',
    symbol: 'USD₮0',
    decimals: 6,
    address: '0x9e29b3aada05bf2d2c827af80bd28dc0b9b4fb0c',
    extra: { name: 'USD₮0', version: '1' },
    explorerTxBase: 'https://web3.okx.com/explorer/x-layer-testnet/tx/',
  },
}

export const PRICING = {
  humanWeb: 'Free',
  freeDailyChecks: 100,
  standardCheckUsd: '0.005',
  standardCheckAmount: '5000',
  deepCheckUsd: '0.02',
  deepCheckAmount: '20000',
  freeBadgesCap: 25,
  badgeFeeAfterCapOkb: '0.001',
  alertsStatus: 'Coming soon',
  tokenSymbol: 'USD₮0',
} as const

export function activeX402Network(): X402Network {
  const raw = process.env.ZHEN_X402_NETWORK
  return raw === 'eip155:1952' ? 'eip155:1952' : 'eip155:196'
}

export function activeTokenAsset(): TokenAssetConfig {
  return USDT0_ASSETS[activeX402Network()]
}

export function payToAddress(): `0x${string}` | null {
  const raw = process.env.ZHEN_PAY_TO?.trim()
  if (!raw || !/^0x[0-9a-fA-F]{40}$/.test(raw)) return null
  return raw as `0x${string}`
}

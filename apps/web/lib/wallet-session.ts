'use client'

import { useSyncExternalStore } from 'react'
import { createWalletClient, custom } from 'viem'
import type { EIP1193Provider } from 'viem'
import type { FoundWallet } from '@/components/WalletPicker'

/** The wallet this tab is connected to. Held in memory only: a reload asks the wallet again (silently, when it allows). */
export interface WalletSession {
  readonly address: `0x${string}`
  readonly name: string
  readonly provider: EIP1193Provider
  /** Answers from the OKX Wallet app (phone or QR code), which takes longer to respond than an extension. */
  readonly remote?: boolean
}

const X_LAYER_HEX = '0xc4' // 196
const REMEMBER_KEY = 'zhen.wallet'

let session: WalletSession | null = null
const listeners = new Set<() => void>()

function set(next: WalletSession | null): void {
  session = next
  for (const l of listeners) l()
}

const subscribe = (cb: () => void): (() => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/** The connected wallet, or null. Server render and first client render both see null. */
export function useWalletSession(): WalletSession | null {
  return useSyncExternalStore(subscribe, () => session, () => null)
}

function remember(rdns: string | undefined): void {
  try {
    if (rdns) localStorage.setItem(REMEMBER_KEY, rdns)
    else localStorage.removeItem(REMEMBER_KEY)
  } catch {
    // Storage can be blocked; the wallet then just asks again next visit.
  }
}

/** Connects through the wallet the user picked and asks it to use X Layer. */
export async function connectWallet(wallet: FoundWallet): Promise<WalletSession> {
  const accounts = (await wallet.provider.request({ method: 'eth_requestAccounts' })) as string[]
  const address = accounts[0]
  if (!address) throw new Error('No account')
  try {
    await wallet.provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: X_LAYER_HEX }] })
  } catch {
    // Some wallets refuse the switch call; signing the payment does not need it, so go on.
  }
  const next: WalletSession = { address: address as `0x${string}`, name: wallet.name, provider: wallet.provider, remote: wallet.remote }
  remember(wallet.rdns)
  set(next)
  return next
}

export function disconnectWallet(): void {
  remember(undefined)
  set(null)
}

/** On page load: if a wallet was connected before and still shares an account without a prompt, reuse it. */
export function restoreWallet(wallets: readonly FoundWallet[]): void {
  if (session) return
  let rdns: string | null = null
  try {
    rdns = localStorage.getItem(REMEMBER_KEY)
  } catch {
    return
  }
  const wallet = rdns ? wallets.find((w) => w.rdns === rdns && !w.remote) : undefined
  if (!wallet) return
  void wallet.provider
    .request({ method: 'eth_accounts' })
    .then((accounts) => {
      const address = (accounts as string[])[0]
      if (address && !session) set({ address: address as `0x${string}`, name: wallet.name, provider: wallet.provider })
    })
    .catch(() => undefined)
}

/** The x402 payment signer for the connected wallet (EIP-3009 typed data through eth_signTypedData_v4). */
export function paymentSigner(s: WalletSession): { address: `0x${string}`; signTypedData: (m: { domain: Record<string, unknown>; types: Record<string, unknown>; primaryType: string; message: Record<string, unknown> }) => Promise<`0x${string}`> } {
  const client = createWalletClient({ account: s.address, transport: custom(s.provider) })
  return {
    address: s.address,
    signTypedData: (m) =>
      client.signTypedData({
        account: s.address,
        domain: m.domain,
        types: m.types as never,
        primaryType: m.primaryType,
        message: m.message,
      } as never),
  }
}

export const shortAddress = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

'use client'

// OKX Connect: reaches the OKX Wallet app when the browser has no wallet of its own (a phone browser, or a desktop
// without the extension). It opens the app on a phone and shows a QR code on a desktop. Wrapped as an EIP-1193
// provider so the badge flow treats it like any injected wallet: the app signs and sends, X Layer's RPC answers reads.
import type { EIP1193Provider } from 'viem'
import type { Lang } from './lang'

const CHAIN = 'eip155:196'
const CHAIN_HEX = '0xc4'
const RPC = 'https://rpc.xlayer.tech'
/** OKX Connect's code for a request the user rejected in the app. */
const OKX_USER_REJECTS = 300

type OkxUi = Awaited<ReturnType<typeof import('@okxconnect/ui').OKXUniversalConnectUI.init>>

let uiPromise: Promise<OkxUi> | undefined

/** One OKX Connect instance per page, loaded only when someone picks it: the SDK is large. */
function okxUi(lang: Lang): Promise<OkxUi> {
  uiPromise ??= import('@okxconnect/ui').then(({ OKXUniversalConnectUI, THEME }) =>
    OKXUniversalConnectUI.init({
      dappMetaData: { name: 'Zhen', icon: `${window.location.origin}/assets/zhen-180.png` },
      actionsConfiguration: { modals: 'all' },
      language: lang === 'zh' ? 'zh_CN' : 'en_US',
      uiPreferences: { theme: THEME.LIGHT },
    }),
  )
  return uiPromise
}

/** Starts loading the SDK before anyone picks it, so the first click on "OKX Wallet app" opens its modal at once. */
export function warmOkxConnect(lang: Lang): void {
  okxUi(lang).catch(() => {
    uiPromise = undefined
  })
}

/** A wallet rejection in the shape the badge flow already reads ("You cancelled in the wallet"). */
const rejected = (): Error => Object.assign(new Error('User rejected the request.'), { code: 4001 })

/** Addresses in the session look like eip155:196:0xabc…; only the address is kept. */
function accounts(ui: OkxUi): string[] {
  const raw = ui.session?.namespaces?.eip155?.accounts ?? []
  return [...new Set(raw.map((a) => a.split(':').pop() ?? '').filter((a) => /^0x[0-9a-fA-F]{40}$/.test(a)))]
}

/** Opens OKX Connect's modal unless a session is already live; closing the modal counts as a rejection. */
async function connect(ui: OkxUi): Promise<string[]> {
  if (ui.connected() && accounts(ui).length > 0) return accounts(ui)
  let unsubscribe = (): void => {}
  const closed = new Promise<never>((_, reject) => {
    unsubscribe = ui.onModalStateChange((s) => {
      if (s.status === 'closed' && s.closeReason === 'action-cancelled') reject(rejected())
    })
  })
  try {
    await Promise.race([ui.openModal({ namespaces: { eip155: { chains: [CHAIN], defaultChain: '196', rpcMap: { '196': RPC } } } }), closed])
  } finally {
    unsubscribe()
  }
  const found = accounts(ui)
  if (found.length === 0) throw rejected()
  return found
}

let rpcId = 0

/** Reads go straight to X Layer: the app only signs and sends. */
async function rpc(method: string, params: unknown): Promise<unknown> {
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params: params ?? [] }),
  })
  const body = (await res.json()) as { result?: unknown; error?: { code: number; message: string; data?: unknown } }
  if (body.error) throw Object.assign(new Error(body.error.message), { code: body.error.code, data: body.error.data })
  return body.result
}

/** The OKX Wallet app as an EIP-1193 provider on X Layer. */
export function okxAppProvider(lang: Lang): EIP1193Provider {
  const request = async ({ method, params }: { method: string; params?: unknown }): Promise<unknown> => {
    switch (method) {
      case 'eth_requestAccounts':
        return connect(await okxUi(lang))
      case 'eth_accounts':
        return uiPromise ? accounts(await uiPromise) : []
      case 'eth_chainId':
        return CHAIN_HEX
      case 'wallet_switchEthereumChain':
      case 'wallet_addEthereumChain':
        // The session is opened on X Layer only, so there is nothing to switch to.
        return null
      case 'eth_sendTransaction':
      case 'personal_sign':
      case 'eth_signTypedData_v4': {
        const ui = await okxUi(lang)
        try {
          return await ui.request({ method, params: params as unknown[] }, CHAIN)
        } catch (e) {
          if ((e as { code?: number }).code === OKX_USER_REJECTS) throw rejected()
          throw e
        }
      }
      default:
        return rpc(method, params)
    }
  }
  return { request, on: () => {}, removeListener: () => {} } as unknown as EIP1193Provider
}

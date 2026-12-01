'use client'

import { useState } from 'react'
import { pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import { PRICING } from '@/lib/pricing'
import { saveDeepReceipt } from '@/lib/deep-receipt'
import { connectWallet, paymentSigner, useWalletSession } from '@/lib/wallet-session'
import type { WalletSession } from '@/lib/wallet-session'
import { WalletPicker } from './WalletPicker'

interface DeepResult {
  readonly liveFacts?: { liveHeadBlock?: number; currentHolder?: string | null; badgeActive?: boolean }
  readonly attestation?: { signer?: string; signature?: string }
  readonly payment?: { txHash?: string; amount?: string; payer?: string }
  readonly verdict?: { level?: string; checkedAtBlock?: number }
}

/** wallet: waiting for the signature; paying: signed and settling on X Layer; verifying: paid, reading the receipt. */
type Step = 'idle' | 'wallet' | 'paying' | 'verifying' | 'done'

const X_LAYER_NETWORK = 'eip155:196'

/**
 * "Deep check · $0.002" on a verdict page. Connects a wallet if none is connected, then calls /api/v1/deep-check
 * through the x402 client: the server answers 402, the wallet signs an EIP-3009 USD₮0 authorization (no gas), and the
 * paid answer comes back with Zhen's signed receipt.
 */
export function DeepCheckButton({ lang, href }: { lang: Lang; href: string }) {
  const t = pick(lang)
  const session = useWalletSession()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [step, setStep] = useState<Step>('idle')
  const [error, setError] = useState('')

  async function pay(s: WalletSession): Promise<void> {
    setStep('wallet')
    setError('')
    try {
      const [{ wrapFetchWithPayment, x402Client }, { ExactEvmScheme }] = await Promise.all([
        import('@okxweb3/x402-fetch'),
        import('@okxweb3/x402-evm/exact/client'),
      ])
      const client = new x402Client().register(X_LAYER_NETWORK, new ExactEvmScheme(paymentSigner(s)))
      // The x402 wrapper makes two calls: the first answers 402, then the paid one. Watching them gives the steps.
      const stepped: typeof fetch = async (input, init) => {
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
        const paid = headers.has('payment-signature') || headers.has('x-payment')
        if (paid) setStep('paying')
        const response = await fetch(input, init)
        if (paid && response.ok) setStep('verifying')
        return response
      }
      const res = await wrapFetchWithPayment(stepped, client)(href)
      if (res.status === 402) throw new Error('payment')
      if (!res.ok) throw new Error(`status ${res.status}`)
      const data = (await res.json()) as DeepResult
      // The receipt stays on the verdict page (DeepReceipt) and in this browser, not in a pop-up.
      saveDeepReceipt(href, {
        at: Date.now(),
        liveHeadBlock: data.liveFacts?.liveHeadBlock,
        currentHolder: data.liveFacts?.currentHolder,
        signer: data.attestation?.signer,
        signature: data.attestation?.signature,
        txHash: data.payment?.txHash,
      })
      setStep('done')
      window.setTimeout(() => document.getElementById('deep-receipt')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 100)
    } catch (e) {
      const msg = `${(e as { shortMessage?: string }).shortMessage ?? ''} ${(e as Error).message ?? ''}`
      const code = (e as { code?: number }).code
      setError(
        code === 4001 || /reject|denied|cancel/i.test(msg)
          ? t('You cancelled in the wallet.', '你在钱包中取消了。')
          : /payment|402|insufficient|balance/i.test(msg)
            ? t(`The payment did not go through. Check that this wallet has ${PRICING.deepCheckUsd} ${PRICING.tokenSymbol} on X Layer.`, `付款未完成。请确认这个钱包在 X Layer 上有 ${PRICING.deepCheckUsd} ${PRICING.tokenSymbol}。`)
            : t('The deep check could not finish. Try again.', '深度检查未能完成，请再试一次。'),
      )
      setStep('idle')
    }
  }

  function start(): void {
    setError('')
    if (session) void pay(session)
    else setPickerOpen(true)
  }

  const busy = step === 'wallet' || step === 'paying' || step === 'verifying'
  const label =
    step === 'wallet'
      ? t('Confirm in your wallet…', '请在钱包中确认…')
      : step === 'paying'
        ? t('Paying on X Layer…', '正在 X Layer 上付款…')
        : t('Verifying receipt…', '正在验证回执…')
  return (
    <>
      <button type="button" className="btn btn--primary" onClick={start} disabled={busy}>
        {busy ? <span className="vfy-spin" aria-hidden="true" /> : null}
        {busy ? label : t(`Deep check · $${PRICING.deepCheckUsd}`, `深度检查 · $${PRICING.deepCheckUsd}`)}
      </button>
      {busy ? (
        <span className="dcheck__steps" role="status">
          {t(`Step ${step === 'wallet' ? 1 : step === 'paying' ? 2 : 3} of 3`, `第 ${step === 'wallet' ? 1 : step === 'paying' ? 2 : 3} 步，共 3 步`)}
        </span>
      ) : null}
      {error ? (
        <span className="dcheck__err" role="alert">
          {error}
        </span>
      ) : null}
      <WalletPicker
        lang={lang}
        mode="connect"
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(w) => {
          setPickerOpen(false)
          connectWallet(w).then(pay, () => setError(t('Could not connect.', '连接失败。')))
        }}
      />
    </>
  )
}

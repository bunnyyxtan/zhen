'use client'

import { useEffect, useRef, useState } from 'react'
import { pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import { PRICING } from '@/lib/pricing'
import { connectWallet, paymentSigner, shortAddress, useWalletSession } from '@/lib/wallet-session'
import type { WalletSession } from '@/lib/wallet-session'
import { WalletPicker } from './WalletPicker'

interface DeepResult {
  readonly liveFacts?: { liveHeadBlock?: number; currentHolder?: string | null; badgeActive?: boolean }
  readonly attestation?: { signer?: string; signature?: string }
  readonly payment?: { txHash?: string; amount?: string; payer?: string }
  readonly verdict?: { level?: string; checkedAtBlock?: number }
}

type Step = 'idle' | 'paying' | 'done'

const TX_EXPLORER = 'https://web3.okx.com/explorer/x-layer/tx/'
const X_LAYER_NETWORK = 'eip155:196'

const fmt = (n: number): string => n.toLocaleString('en-US')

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
  const [result, setResult] = useState<DeepResult | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (result && !d.open) d.showModal()
    if (!result && d.open) d.close()
  }, [result])

  async function pay(s: WalletSession): Promise<void> {
    setStep('paying')
    setError('')
    try {
      const [{ wrapFetchWithPayment, x402Client }, { ExactEvmScheme }] = await Promise.all([
        import('@okxweb3/x402-fetch'),
        import('@okxweb3/x402-evm/exact/client'),
      ])
      const client = new x402Client().register(X_LAYER_NETWORK, new ExactEvmScheme(paymentSigner(s)))
      const res = await wrapFetchWithPayment(fetch, client)(href)
      if (res.status === 402) throw new Error('payment')
      if (!res.ok) throw new Error(`status ${res.status}`)
      setResult((await res.json()) as DeepResult)
      setStep('done')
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

  const busy = step === 'paying'
  return (
    <>
      <button type="button" className="btn btn--primary" onClick={start} disabled={busy}>
        {busy ? <span className="vfy-spin" aria-hidden="true" /> : null}
        {busy ? t('Waiting for your wallet…', '等待钱包确认…') : t(`Deep check · $${PRICING.deepCheckUsd}`, `深度检查 · $${PRICING.deepCheckUsd}`)}
      </button>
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
      <dialog ref={dialog} className="wp" aria-labelledby="dc-h" onClose={() => setResult(null)} onClick={(e) => (e.target === e.currentTarget ? setResult(null) : undefined)}>
        <div className="wp__sheet">
          <header className="wp__head">
            <div>
              <h2 id="dc-h">{t('Deep check done', '深度检查完成')}</h2>
              <p>{t('Read live from X Layer and signed by Zhen.', '已从 X Layer 实时读取，并由 Zhen 签名。')}</p>
            </div>
            <button type="button" className="wp__close" onClick={() => setResult(null)} aria-label={t('Close', '关闭')}>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </header>
          {result ? (
            <dl className="vx-facts dcheck__facts">
              {result.liveFacts?.liveHeadBlock ? (
                <div>
                  <dt>{t('Live block', '实时区块')}</dt>
                  <dd className="mono">{fmt(result.liveFacts.liveHeadBlock)}</dd>
                </div>
              ) : null}
              {result.liveFacts?.currentHolder ? (
                <div>
                  <dt>{t('Holder now', '当前持有者')}</dt>
                  <dd className="mono">{shortAddress(result.liveFacts.currentHolder)}</dd>
                </div>
              ) : null}
              {result.attestation?.signer ? (
                <div>
                  <dt>{t('Signed by', '签名者')}</dt>
                  <dd className="mono">{shortAddress(result.attestation.signer)}</dd>
                </div>
              ) : null}
              {result.payment?.txHash ? (
                <div>
                  <dt>{t('Payment', '付款')}</dt>
                  <dd>
                    <a className="link mono" href={`${TX_EXPLORER}${result.payment.txHash}`} target="_blank" rel="noopener noreferrer">
                      {result.payment.txHash.slice(0, 10)}…
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>
      </dialog>
    </>
  )
}

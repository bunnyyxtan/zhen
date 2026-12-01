'use client'

import { useState } from 'react'
import { pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import { useDeepReceipt } from '@/lib/deep-receipt'
import { shortAddress } from '@/lib/wallet-session'

const TX_EXPLORER = 'https://web3.okx.com/explorer/x-layer/tx/'
const fmt = (n: number): string => n.toLocaleString('en-US')

/** The last deep check paid for on this verdict, kept on the page (and in this browser) after it is done. */
export function DeepReceipt({ lang, id }: { lang: Lang; id: string }) {
  const t = pick(lang)
  const r = useDeepReceipt(id)
  const [copied, setCopied] = useState(false)
  if (!r) return null
  const copyTx = (): void => {
    if (!r.txHash) return
    void navigator.clipboard.writeText(r.txHash).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <section className="vx-panel" id="deep-receipt" aria-labelledby="dr-h">
      <h2 id="dr-h" className="vx-panel__h">
        {t('Last deep check', '最近一次深度检查')}
      </h2>
      <dl className="vx-facts">
        <div>
          <dt>{t('Checked', '检查时间')}</dt>
          <dd>{new Date(r.at).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</dd>
        </div>
        {r.liveHeadBlock ? (
          <div>
            <dt>{t('Live block', '实时区块')}</dt>
            <dd>{fmt(r.liveHeadBlock)}</dd>
          </div>
        ) : null}
        {r.currentHolder ? (
          <div>
            <dt>{t('Holder then', '当时持有者')}</dt>
            <dd title={r.currentHolder}>{shortAddress(r.currentHolder)}</dd>
          </div>
        ) : null}
        {r.signer ? (
          <div>
            <dt>{t('Signed by', '签名者')}</dt>
            <dd title={r.signer}>{shortAddress(r.signer)}</dd>
          </div>
        ) : null}
        {r.signature ? (
          <div>
            <dt>{t('Signature', '签名')}</dt>
            <dd title={r.signature}>{`${r.signature.slice(0, 10)}…${r.signature.slice(-6)}`}</dd>
          </div>
        ) : null}
        {r.txHash ? (
          <div>
            <dt>{t('Payment', '付款')}</dt>
            <dd style={{ overflowWrap: 'anywhere' }}>
              <a href={`${TX_EXPLORER}${r.txHash}`} target="_blank" rel="noopener noreferrer">
                {r.txHash}
              </a>{' '}
              <button type="button" className="bdg__copy" onClick={copyTx}>
                {copied ? t('Copied', '已复制') : t('Copy', '复制')}
              </button>
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  )
}

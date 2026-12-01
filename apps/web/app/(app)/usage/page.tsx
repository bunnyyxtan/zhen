import type { Metadata } from 'next'
import { CopyIcon } from '@/components/CopyIcon'
import { i18n } from '@/lib/i18n'
import { isTestWallet } from '@/lib/test-wallets'
import { getLaunchSwitch, pricingMode } from '@/lib/launch-switch'
import { PRICING, USDT0_ASSETS, activeTokenAsset } from '@/lib/pricing'
import { XLAYER_EXPLORER } from '@/lib/registry-abi'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'
import { explorerTxUrl, getUsageSummary } from '@/lib/usage'

export const dynamic = 'force-dynamic'

const short = (a: string): string => `${a.slice(0, 8)}…${a.slice(-6)}`

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Usage & Payment Proof', '用量与链上支付记录'),
    t(
      'Public ledger of paid x402 API checks, signed deep checks, and on-chain ZhenRegistry seller badges on X Layer.',
      '公开展示 X Layer 上已结算的 x402 标准检查、签名深度检查与 ZhenRegistry 链上徽章记录。',
    ),
    '/usage',
    lang,
  )
}

export default async function UsagePage() {
  const { t, l } = await i18n()
  const [usage, sw] = await Promise.all([getUsageSummary(), getLaunchSwitch()])
  const asset = activeTokenAsset()
  const mode = pricingMode(sw)
  const allTestPayments = usage.recentPayments.length > 0 && usage.recentPayments.every((r) => isTestWallet(r.payer))

  return (
    <>
      <header className="pg-head">
        <h1>{t('Live demo ledger', '实时演示账本')}</h1>
        <p>
          {mode === 'all-paid'
            ? t(
                `Paid API calls settle directly to the seller wallet in ${PRICING.tokenSymbol} on ${asset.name} (${asset.network}). Every entry links to an X Layer transaction.`,
                `付费 API 调用在 ${asset.name}（${asset.network}）以 ${PRICING.tokenSymbol} 直接结算至收款钱包，每笔记录均可核对链上交易。`,
              )
            : mode === 'deep-only'
              ? t(
                  `Deep checks are paid ($${PRICING.deepCheckUsd} ${PRICING.tokenSymbol} via x402); basic checks stay free. Every payment below links to an X Layer transaction, and project test wallets are labelled.`,
                  `深度检查按次付费（$${PRICING.deepCheckUsd} ${PRICING.tokenSymbol}，x402）；基础检查保持免费。下方每笔付款均可在 X Layer 上核对，项目测试钱包已标注。`,
                )
              : t(
                  'Free during launch: all API checks are currently free while the launch switch is off. Counters below show real on-chain settlements, with project test transactions labelled.',
                  '上线期免费：当前支付开关处于关闭状态，全部检查免费开放。下方计数器仅展示真实链上结算记录，项目自测交易已标注。',
                )}
        </p>
      </header>

      <section className="kpis kpis--4" aria-label={t('Usage summary', '用量概览')}>
        <div className="kpi">
          <p className="kpi__label">{allTestPayments ? t('Settled standard checks (test)', '已结算标准检查（测试）') : t('Paid standard checks', '已付费标准检查')}</p>
          <p className="kpi__value">{fmt(usage.paidChecks)}</p>
          <p className="kpi__note">
            {mode === 'all-paid'
              ? t(`$${PRICING.standardCheckUsd} ${PRICING.tokenSymbol} after ${PRICING.freeDailyChecks}/day`, `每日 ${PRICING.freeDailyChecks} 次后 $${PRICING.standardCheckUsd}`)
              : t('Basic checks are free', '基础检查免费')}
          </p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Paid deep checks', '已付费深度检查')}</p>
          <p className="kpi__value">{fmt(usage.paidDeepChecks)}</p>
          <p className="kpi__note">{t(`$${PRICING.deepCheckUsd} ${PRICING.tokenSymbol} signed receipt`, `$${PRICING.deepCheckUsd} 附带 EIP-712 签名`)}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">
            {allTestPayments
              ? t('Settled so far (test payments)', '已结算金额（测试交易）')
              : t(`Total ${PRICING.tokenSymbol} earned`, `累计 ${PRICING.tokenSymbol} 收入`)}
          </p>
          <p className="kpi__value">${usage.totalUsdt0}</p>
          <p className="kpi__note">
            {allTestPayments
              ? t('All from project test wallets', '全部来自项目测试钱包')
              : mode === 'free'
                ? t('Free during launch', '上线期免费')
                : asset.network}
          </p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Badges recorded', '已记录徽章')}</p>
          <p className="kpi__value">
            {fmt(usage.badgesRecorded)} / {usage.freeBadgesCap}
          </p>
          <p className="kpi__note">
            {usage.badgeFeeOkb === '0'
              ? t(`Free first ${usage.freeBadgesCap}, then ${PRICING.badgeFeeAfterCapOkb} OKB`, `前 ${usage.freeBadgesCap} 个免费，之后 ${PRICING.badgeFeeAfterCapOkb} OKB`)
              : `${usage.badgeFeeOkb} OKB`}
          </p>
        </div>
      </section>

      <section className="panel-app panel-app--flush" aria-labelledby="paid-h">
        <header className="panel-app__head" style={{ padding: 'var(--s-4) var(--s-5) 0' }}>
          <h2 id="paid-h">{t('Settled x402 API payments', '已结算的 x402 接口支付')}</h2>
          <p>{t('Direct USD₮0 settlements verified by the OKX facilitator.', '由 OKX Facilitator 验证并直付的 USD₮0 链上结算。')}</p>
        </header>
        {usage.recentPayments.length === 0 ? (
          <p className="empty">
            {t(
              '0 paid x402 transactions recorded yet. Once payments are enabled and agents settle checks on X Layer, transaction hashes appear here.',
              '暂无已结算的 x402 交易（0 笔）。开启支付并由代理在 X Layer 结算后，交易哈希将显示在此处。',
            )}
          </p>
        ) : (
          <table className="tbl tbl--dir">
            <thead>
              <tr>
                <th scope="col">{t('Kind', '类型')}</th>
                <th scope="col">{t('Target', '对象')}</th>
                <th scope="col">{t('Amount', '金额')}</th>
                <th scope="col">{t('Payer', '付款方')}</th>
                <th scope="col">{t('Network', '网络')}</th>
                <th scope="col">{t('Transaction', '链上交易')}</th>
              </tr>
            </thead>
            <tbody>
              {usage.recentPayments.map((r) => (
                <tr key={`${r.txHash}-${r.timestamp}`}>
                  <td className="td-head">{r.kind === 'deep-check' ? t('Deep check', '深度检查') : t('Standard check', '标准检查')}</td>
                  <td className="mono" data-label={t('Target', '对象')}>
                    {r.target}
                  </td>
                  <td className="mono" data-label={t('Amount', '金额')}>
                    ${r.amountUsd} {PRICING.tokenSymbol}
                  </td>
                  <td className="mono" data-label={t('Payer', '付款方')}>
                    {r.payer ? short(r.payer) : '—'} {isTestWallet(r.payer) ? <span className="tx-test">{t('test', '测试')}</span> : null}
                  </td>
                  <td data-label={t('Network', '网络')}>{USDT0_ASSETS['eip155:196'].name}</td>
                  <td className="mono" data-label={t('Transaction', '链上交易')}>
                    {r.txHash ? (
                      <span style={{ wordBreak: 'break-all' }}>
                        <a href={explorerTxUrl(r.txHash)} target="_blank" rel="noopener noreferrer" title={r.txHash}>
                          {r.txHash}
                        </a>{' '}
                        <CopyIcon value={r.txHash} />
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel-app panel-app--flush" aria-labelledby="badge-proof-h">
        <header className="panel-app__head" style={{ padding: 'var(--s-4) var(--s-5) 0' }}>
          <h2 id="badge-proof-h">{t('On-chain ZhenRegistry badges', '链上 ZhenRegistry 徽章记录')}</h2>
          <p>
            <a href={l('/badges')}>{t('Open full badges directory', '打开完整徽章目录')}</a>
          </p>
        </header>
        <table className="tbl tbl--dir">
          <thead>
            <tr>
              <th scope="col">{t('Subject', '对象')}</th>
              <th scope="col">{t('Recorder', '记录者')}</th>
              <th scope="col" className="num">
                {t('Block', '区块')}
              </th>
              <th scope="col" className="num">
                {t('Tx', '交易')}
              </th>
            </tr>
          </thead>
          <tbody>
            {usage.badges.map((b) => (
              <tr key={b.subject}>
                <td className="td-head">{b.href ? <a href={l(b.href)}>{b.label}</a> : b.label}</td>
                <td className="mono" data-label={t('Recorder', '记录者')}>
                  <a href={l(`/a/${b.seller}`)}>{short(b.seller)}</a> {isTestWallet(b.seller) ? <span className="tx-test">{t('test', '测试')}</span> : null}
                </td>
                <td className="mono num" data-label={t('Block', '区块')}>
                  {b.issuedAtBlock ? fmt(b.issuedAtBlock) : '—'}
                </td>
                <td className="mono num" data-label={t('Tx', '交易')}>
                  {b.tx ? (
                    <span style={{ wordBreak: 'break-all' }}>
                      <a href={`${XLAYER_EXPLORER}/tx/${b.tx}`} target="_blank" rel="noopener noreferrer" title={b.tx}>
                        {b.tx}
                      </a>{' '}
                      <CopyIcon value={b.tx} />
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

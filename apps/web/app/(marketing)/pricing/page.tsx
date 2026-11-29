import type { Metadata } from 'next'
import { DocSection, ProtocolStandalonePage } from '@/components/DocPage'
import { siteLink } from '@/lib/hosts'
import { i18n } from '@/lib/i18n'
import { getLaunchSwitch, pricingMode } from '@/lib/launch-switch'
import { PRICING } from '@/lib/pricing'
import { pageMeta } from '@/lib/share'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Pricing', '价格'),
    t(
      'Checks on the website are free. The deep check costs $0.002 and the first 25 seller badges are free.',
      '网站上的检查免费。深度检查 0.002 美元，前 25 枚卖家徽章免费。',
    ),
    '/pricing',
    lang,
  )
}

export default async function PricingPage() {
  const { lang, t } = await i18n()
  const mode = pricingMode(await getLaunchSwitch())
  const deep = `$${PRICING.deepCheckUsd} ${PRICING.tokenSymbol}`

  const rows: readonly (readonly [string, string, string])[] = [
    [
      t('Checks', '检查'),
      mode === 'all-paid' ? t(`${PRICING.freeDailyChecks} free a day, then $${PRICING.standardCheckUsd}`, `每天 ${PRICING.freeDailyChecks} 次免费，之后 ${PRICING.standardCheckUsd} 美元`) : t('Free', '免费'),
      t('On the website and through the API. Copies, look-alike processors and PoD tie risk, read from the whole X Layer index.', '网站和接口都可使用。从完整的 X Layer 索引读取副本、同名处理器和 PoD 平局风险。'),
    ],
    [
      t('Deep check', '深度检查'),
      mode === 'free' ? t(`Free for now, then ${deep}`, `暂时免费，之后 ${deep}`) : deep,
      t('Reads the chain live for the current owner and badge, and returns a signed receipt. Paid per call with x402, no account.', '实时读取当前持有者和徽章，并返回签名回执。按次通过 x402 付费，无需账号。'),
    ],
    [
      t('Seller badge', '卖家徽章'),
      t(`First ${PRICING.freeBadgesCap} free, then ${PRICING.badgeFeeAfterCapOkb} OKB`, `前 ${PRICING.freeBadgesCap} 枚免费，之后 ${PRICING.badgeFeeAfterCapOkb} OKB`),
      t('Free means you pay only network gas. The badge lapses on its own when the circuit changes hands.', '免费指只付网络 Gas。电路转手后徽章自动失效。'),
    ],
    [
      t('Watchlist alerts', '关注提醒'),
      t('Free', '免费'),
      t(`Up to ${PRICING.freeTelegramWatchesPerChat} watches per Telegram chat and ${PRICING.freeWebhooksPerAddress} signed webhooks per address, plus an open RSS and JSON feed.`, `每个 Telegram 聊天最多 ${PRICING.freeTelegramWatchesPerChat} 个关注，每个地址最多 ${PRICING.freeWebhooksPerAddress} 个签名 Webhook，另有公开的 RSS 与 JSON 订阅。`),
    ],
  ]

  return (
    <ProtocolStandalonePage
      eyebrow={t('Plans & fees', '方案与费用')}
      title={t('Pricing', '价格')}
      lead={t(
        'Checking is free. You pay for the deep check, and only the badge fee beyond the first 25 free badges.',
        '检查免费。深度检查按次付费，徽章只在前 25 枚之后收费。',
      )}
      meta={[
        { label: t('Checks', '检查'), value: mode === 'all-paid' ? t('Free allowance', '免费额度') : t('Free', '免费') },
        { label: t('Deep check', '深度检查'), value: deep },
        { label: t('Badges', '徽章'), value: t(`First ${PRICING.freeBadgesCap} free`, `前 ${PRICING.freeBadgesCap} 枚免费`) },
      ]}
    >
      <section className="sp-panel">
        <DocSection id="s1" num="01" title={t('What costs what', '各项费用')}>
          <div className="doc-tbl-wrap">
            <table className="doc-tbl">
              <thead>
                <tr>
                  <th>{t('Item', '项目')}</th>
                  <th>{t('Price', '价格')}</th>
                  <th>{t('Notes', '说明')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([item, price, note]) => (
                  <tr key={item}>
                    <td><strong>{item}</strong></td>
                    <td>{price}</td>
                    <td>{note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {t('Try a check at ', '先去 ')}
            <a href={siteLink(lang, '/check')}>{t('the check page', '检查页')}</a>
            {t('. API details are in the ', ' 试一次。接口细节见')}
            <a href={siteLink(lang, '/docs/api')}>{t('API docs', 'API 文档')}</a>
            {t('.', '。')}
          </p>
        </DocSection>
      </section>
    </ProtocolStandalonePage>
  )
}

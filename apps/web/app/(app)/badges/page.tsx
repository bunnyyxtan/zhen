import type { Metadata } from 'next'
import { Heat, levelText } from '@/components/VerdictView'
import { WalletAuditButton } from '@/components/WalletAuditButton'
import { countOnChainBadges, listBadges } from '@/lib/badges-list'
import { i18n } from '@/lib/i18n'
import { isTestWallet } from '@/lib/test-wallets'
import { readFee } from '@/lib/registry'
import { REGISTRY_ADDRESS, XLAYER_EXPLORER } from '@/lib/registry-abi'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'
import { PRICING } from '@/lib/pricing'

export const dynamic = 'force-dynamic'

const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('On-chain badges', '链上徽章目录'),
    t(
      'Seller badges recorded on ZhenRegistry on X Layer mainnet, with live holder-bound status.',
      '记录在 X Layer 主网 ZhenRegistry 合约上的卖家徽章与实时持有者有效性。',
    ),
    '/badges',
    lang,
  )
}

export default async function BadgesPage() {
  const { lang, t, l } = await i18n()
  const [rows, totalMinted, fee] = await Promise.all([listBadges(), countOnChainBadges(), readFee()])
  const activeCount = rows.filter((r) => r.active === true && !r.revoked).length

  return (
    <>
      <header className="pg-head pg-head--row">
        <div>
          <h1>{t('Badges', '链上徽章')}</h1>
          <p>
            {t(
              'Holder-bound seller attestations recorded on ZhenRegistry (X Layer 196). A circuit badge stays active only while its recorder holds the circuit.',
              '记录在 X Layer 196 主网 ZhenRegistry 上的持有者绑定卖家徽章。电路转手后，isVerified 会自动失效。',
            )}
          </p>
        </div>
        <WalletAuditButton lang={lang} label={['Check my wallet & badge', '检查钱包并记录徽章']} />
      </header>

      <section className="kpis kpis--4" aria-label={t('Registry summary', '注册合约概览')}>
        <div className="kpi">
          <p className="kpi__label">{t('Active on X Layer', '当前有效徽章')}</p>
          <p className="kpi__value">{fmt(activeCount)}</p>
          <p className="kpi__note">{t('Verified live via ownerOf()', '通过 ownerOf() 实时校验')}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Recorded badges', '已记录总数')}</p>
          <p className="kpi__value">
            {fmt(totalMinted)} / {PRICING.freeBadgesCap}
          </p>
          <p className="kpi__note">{t(`First ${PRICING.freeBadgesCap} free, then ${PRICING.badgeFeeAfterCapOkb} OKB`, `前 ${PRICING.freeBadgesCap} 个免费，之后 ${PRICING.badgeFeeAfterCapOkb} OKB`)}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Launch fee', '当前记录费用')}</p>
          <p className="kpi__value">{fee === undefined ? '—' : fee === '0' ? '0 OKB' : `${fee} OKB`}</p>
          <p className="kpi__note">{fee === '0' ? t('Free during launch (gas only)', '上线期免费（仅需 gas）') : t('Read live from ZhenRegistry', '实时读取自合约')}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Registry contract', '注册合约')}</p>
          <p className="kpi__value" style={{ fontSize: '16px', paddingTop: '6px' }}>
            <a className="mono" href={`${XLAYER_EXPLORER}/address/${REGISTRY_ADDRESS}`} rel="noopener noreferrer">
              {short(REGISTRY_ADDRESS)}
            </a>
          </p>
          <p className="kpi__note">{t('EIP-712 + ERC-8021 attributed', 'EIP-712 签名 + ERC-8021 归因')}</p>
        </div>
      </section>

      <section className="panel-app panel-app--flush" aria-label={t('Badge records', '徽章记录')}>
        {rows.length === 0 ? (
          <p className="empty">
            {t(
              'No badges read yet in this snapshot. Connect your wallet above or open any non-danger circuit to record the first.',
              '当前快照中暂无徽章记录。连接上方钱包或打开任意非高危电路即可记录。',
            )}
          </p>
        ) : (
          <table className="tbl tbl--dir">
            <thead>
              <tr>
                <th scope="col">{t('Subject', '对象')}</th>
                <th scope="col">{t('Kind', '类型')}</th>
                <th scope="col">{t('Verdict', '检查结果')}</th>
                <th scope="col">{t('Status', '链上状态')}</th>
                <th scope="col">{t('Recorder', '记录者')}</th>
                <th scope="col" className="num">
                  {t('Checked block', '检查区块')}
                </th>
                <th scope="col" className="num">
                  {t('Issued block', '上链区块')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.subject}>
                  <td className="td-head">
                    {r.href ? <a href={l(r.href)}>{r.label}</a> : <span className="mono">{r.label}</span>}
                    <span className="tbl__sub mono">{r.sub}</span>
                  </td>
                  <td data-label={t('Kind', '类型')}>{r.kind === 'processor' ? t('Processor', '处理器') : t('Circuit', '电路')}</td>
                  <td data-label={t('Verdict', '检查结果')}>
                    <span className="heat-cell">
                      <Heat level={r.level} />
                      <span>{levelText(r.level, lang)}</span>
                    </span>
                  </td>
                  <td data-label={t('Status', '链上状态')}>
                    {r.revoked ? (
                      <span className="badge-tag badge-tag--revoked">{t('Revoked', '已撤销')}</span>
                    ) : r.active === true ? (
                      <span className="badge-tag badge-tag--on">{t('Active', '有效')}</span>
                    ) : r.active === false ? (
                      <span className="badge-tag">{t('Lapsed on transfer', '转手已失效')}</span>
                    ) : (
                      <span className="muted">{t('Unread', '未读取')}</span>
                    )}
                  </td>
                  <td className="mono" data-label={t('Recorder', '记录者')}>
                    <a href={l(`/a/${r.seller}`)}>{short(r.seller)}</a> {isTestWallet(r.seller) ? <span className="tx-test">{t('test', '测试')}</span> : null}
                  </td>
                  <td className="num mono" data-label={t('Checked block', '检查区块')}>{r.checkedAtBlock ? fmt(r.checkedAtBlock) : '—'}</td>
                  <td className="num mono" data-label={t('Issued block', '上链区块')}>
                    {r.tx ? (
                      <a href={`${XLAYER_EXPLORER}/tx/${r.tx}`} rel="noopener noreferrer">
                        {r.issuedAtBlock ? fmt(r.issuedAtBlock) : t('Tx', '交易')}
                      </a>
                    ) : r.issuedAtBlock ? (
                      fmt(r.issuedAtBlock)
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

      <p className="note-app">
        {t('Integrate live badge shields in any marketplace via ', '在交易市场集成实时徽章：')}
        <a href={l('/docs/badges')}>/docs/badges</a>
        {' · '}
        <code>GET /api/v1/badge/svg</code>
        {' · '}
        <a href="https://repo.sourcify.dev/196/0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819" rel="noopener noreferrer">
          {t('Verified source (Sourcify 196)', '已验证源码 (Sourcify 196)')}
        </a>
      </p>
    </>
  )
}

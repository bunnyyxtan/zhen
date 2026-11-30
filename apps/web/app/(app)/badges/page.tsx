import type { Metadata } from 'next'
import { VerdictLink } from '@/components/CheckSearch'
import { Heat, levelText } from '@/components/VerdictView'
import { WalletAuditButton } from '@/components/WalletAuditButton'
import { countOnChainBadges, listBadges } from '@/lib/badges-list'
import { i18n } from '@/lib/i18n'
import { isTestWallet } from '@/lib/test-wallets'
import { pathFor } from '@/lib/public-verdict'
import { badgeableExamples } from '@/lib/records'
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
  const eligible = badgeableExamples(6)
  // Every recorded badge so far came from a test wallet: say so, so the ledger reads as a demo and not as adoption.
  const demoOnly = rows.length > 0 && rows.every((r) => isTestWallet(r.seller))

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
          <p className="kpi__label">{t('Active now', '当前有效')}</p>
          <p className="kpi__value">{fmt(activeCount)}</p>
          <p className="kpi__note">{t('Still valid: the recorder holds the circuit today (checked live)', '仍然有效：记录者现在仍持有该电路（实时校验）')}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Recorded in total', '累计已记录')}</p>
          <p className="kpi__value">{fmt(totalMinted)}</p>
          <p className="kpi__note">
            {t(
              `Every badge ever recorded, including ones that are no longer active. First ${PRICING.freeBadgesCap} are free, then ${PRICING.badgeFeeAfterCapOkb} OKB.`,
              `历史上记录过的全部徽章，包括已失效的。前 ${PRICING.freeBadgesCap} 个免费，之后 ${PRICING.badgeFeeAfterCapOkb} OKB。`,
            )}
          </p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Launch fee', '当前记录费用')}</p>
          <p className="kpi__value">{fee === undefined ? '—' : fee === '0' ? '0 OKB' : `${fee} OKB`}</p>
          <p className="kpi__note">{fee === '0' ? t(`First ${PRICING.freeBadgesCap} free (gas only), then ${PRICING.badgeFeeAfterCapOkb} OKB`, `前 ${PRICING.freeBadgesCap} 个免费（仅需 gas），之后 ${PRICING.badgeFeeAfterCapOkb} OKB`) : t('Read live from ZhenRegistry', '实时读取自合约')}</p>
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

      {demoOnly ? (
        <p className="note-app">
          {t(
            'Demo ledger: every badge below was recorded from a test wallet to show how the flow works. A real seller badge appears here once a holder records one.',
            '演示账本：下方所有徽章都由测试钱包记录，用来演示流程。持有者记录真实卖家徽章后会显示在这里。',
          )}
        </p>
      ) : null}

      <section className="panel-app panel-app--flush" aria-label={t('Badge records', '徽章记录')}>
        {rows.length === 0 ? (
          <p className="empty">
            {t(
              'No badges read yet in this snapshot. Connect your wallet above or open an eligible origin circuit to record one.',
              '当前快照中暂无徽章记录。连接上方钱包或打开符合条件的起源电路即可记录。',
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
                    {r.href ? <VerdictLink href={l(r.href)}>{r.label}</VerdictLink> : <span className="mono">{r.label}</span>}
                    <span className="tbl__sub mono">{r.sub}</span>
                  </td>
                  <td data-label={t('Kind', '类型')}>{r.kind === 'processor' ? t('Processor', '处理器') : t('Circuit', '电路')}</td>
                  <td data-label={t('Verdict', '检查结果')}>
                    <span className="heat-cell">
                      <Heat level={r.stale && r.currentLevel ? r.currentLevel : r.level} />
                      <span>{levelText(r.stale && r.currentLevel ? r.currentLevel : r.level, lang)}</span>
                    </span>
                  </td>
                  <td data-label={t('Status', '链上状态')}>
                    {r.revoked ? (
                      <span className="badge-tag badge-tag--revoked">{t('Revoked', '已撤销')}</span>
                    ) : r.stale ? (
                      <span className="badge-tag badge-tag--stale">{t('Stale: verdict is now worse', '已过期：现在的结果更差')}</span>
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

      {eligible.length > 0 ? (
        <section className="vx-more" aria-labelledby="bdg-eligible-h">
          <div className="vx-more__head">
            <h2 id="bdg-eligible-h">{t('Circuits that qualify for a badge now', '现在可以记录徽章的电路')}</h2>
            <p>
              {t(
                'A few circuits whose verdict allows a badge. Whoever holds one can record it from its page.',
                '几个检查结果允许记录徽章的电路。持有者可以在电路页面记录徽章。',
              )}
            </p>
          </div>
          <ul className="vx-list vx-list--wide">
            {eligible.map((r) => (
              <li key={`${r.processor}-${r.id}`}>
                <VerdictLink href={l(pathFor({ kind: 'circuit', processor: r.processor, id: r.id }))}>
                  <span className="vx-list__label">{`${r.processorName || t('Unnamed processor', '未命名处理器')} #${r.id}`}</span>
                  <span className="vx-list__sub">{`${r.id}.2.${r.idx}`}</span>
                </VerdictLink>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="panel-app bdg-guide" aria-labelledby="bdg-how-h">
        <header className="panel-app__head">
          <h2 id="bdg-how-h">{t('How seller badges work', '卖家徽章如何运作')}</h2>
          <p>
            {t(
              'A badge lets a circuit holder or processor deployer anchor Zhen’s provenance reading on X Layer before listing.',
              '徽章让电路持有者或处理器部署者在挂单前将 Zhen 的溯源检查结果记录到 X Layer 链上。',
            )}
          </p>
        </header>
        <div className="bdg-guide__cols">
          <div className="bdg-guide__item">
            <h3>{t('1. Who can record one', '1. 谁可以记录')}</h3>
            <p>
              {t(
                'Only the current ERC-721 holder of an origin circuit or the deployer of a non-conflicting processor. Duplicates, reference baselines, shared templates, own re-mints, and look-alike processor names are excluded.',
                '仅限起源电路的当前 ERC-721 持有者或无名称冲突处理器的部署者。重复设计、参考基线、共用模板、同钱包再次铸造及同名混淆处理器均不可记录。',
              )}
            </p>
          </div>
          <div className="bdg-guide__item">
            <h3>{t('2. What it proves on-chain', '2. 链上证明什么')}</h3>
            <p>
              {t(
                'ZhenRegistry stores the signed verdictHash, checkedAtBlock, and recorder wallet. Calling isVerified(subject) checks live ownerOf() on X Layer, so a circuit badge lapses automatically the moment the token transfers.',
                'ZhenRegistry 在链上保存签名的 verdictHash、checkedAtBlock 与记录者钱包。调用 isVerified(subject) 会实时核对 ownerOf()，电路一旦转手，旧徽章自动失效。',
              )}
            </p>
          </div>
          <div className="bdg-guide__item">
            <h3>{t('3. Try it on a verdict page', '3. 在结果页查看')}</h3>
            <p>
              {t(
                'Open any eligible verdict page to inspect the Seller badge panel in the sidebar, or connect a wallet above to audit everything you hold.',
                '打开任意符合条件的结果页即可在右侧栏查看“卖家徽章”面板，或点击上方按钮只读检查你钱包持有的全部电路。',
              )}
            </p>
            <p className="bdg-guide__links">
              <VerdictLink href={l('/c/0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6/80')}>
                {t('Open FAB-Genisis #80 (eligible origin)', '查看 FAB-Genisis #80（可记录起源电路）')}
              </VerdictLink>
              {' · '}
              <a href={l('/docs/badges')}>{t('Badge contract docs', '徽章合约文档')}</a>
            </p>
          </div>
        </div>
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

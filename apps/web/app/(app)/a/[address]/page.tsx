import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import type { Address, Hex } from 'viem'
import { Pager } from '@/components/VerdictPage'
import { Heat, levelText } from '@/components/VerdictView'
import { WalletAuditButton } from '@/components/WalletAuditButton'
import { WatchButton } from '@/components/WatchButton'
import { GetAlertsButton } from '@/components/GetAlertsButton'
import { circuitSubject, processorSubject } from '@/lib/badge-typed'
import { i18n } from '@/lib/i18n'
import { pathFor } from '@/lib/public-verdict'
import { addressSummary, deployedProcessorsEnriched, heldCircuitsEnriched, holdersAsOf, PAGE_SIZE, pageParam } from '@/lib/records'
import { readBadgesMap, readFee } from '@/lib/registry'
import { XLAYER_EXPLORER } from '@/lib/registry-abi'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'

export const dynamic = 'force-dynamic'

type Params = Promise<{ address: string }>
type Search = Promise<Record<string, string | string[] | undefined>>

const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { address } = await params
  if (!ADDRESS.test(address)) return {}
  const { lang, t } = await i18n()
  const a = address.toLowerCase()
  return {
    ...pageMeta(
      `${t('Address', '地址')} ${short(a)}`,
      t('TapeOut circuits this address holds, processors it deployed, and ZhenRegistry badge eligibility on X Layer.', '这个地址在 X Layer 上持有的 TapeOut 电路、部署的处理器与徽章状态。'),
      `/a/${a}`,
      lang,
    ),
    robots: { index: false },
  }
}

export default async function AddressPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { address } = await params
  const { lang, t, l } = await i18n()
  if (!ADDRESS.test(address)) notFound()
  const a = address.toLowerCase()
  if (address !== a) permanentRedirect(l(`/a/${a}`))
  const page = pageParam((await searchParams).page)
  const sum = addressSummary(a)
  const held = sum.circuits > 0 ? heldCircuitsEnriched(a, page) : []
  const deployed = sum.deployed > 0 ? deployedProcessorsEnriched(a) : []
  const asOf = holdersAsOf()

  const subjects: Hex[] = [
    ...deployed.map((p) => processorSubject(p.address as Address)),
    ...held.map((c) => circuitSubject(c.processor as Address, c.id)),
  ]
  const [badges, fee] = await Promise.all([readBadgesMap(subjects), readFee()])

  const eligibleOnPage = held.filter((c) => c.canBadge).length + deployed.filter((p) => p.canBadge).length
  let activeBadges = 0
  for (const b of badges.values()) {
    if (b && b.active && !b.revoked) activeBadges += 1
  }
  const freeLaunch = fee === '0'

  return (
    <>
      <nav className="vp__crumbs" aria-label={t('Breadcrumb', '位置')}>
        <ol>
          <li>
            <a href={l('/check')}>{t('Check', '检查')}</a>
          </li>
          <li>
            <span aria-current="page">{t('Address', '地址')}</span>
          </li>
        </ol>
      </nav>
      <header className="pg-head pg-head--row">
        <div>
          <h1 className="mono-h">{short(a)}</h1>
          <p>
            <span className="mono">{a}</span> ·{' '}
            <a href={`${XLAYER_EXPLORER}/address/${a}`} rel="noopener noreferrer">
              {t('View on the X Layer explorer', '在 X Layer 浏览器中查看')}
            </a>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
          <WatchButton lang={lang} target={`address:${a}`} label={`Wallet ${short(a)}`} />
          <GetAlertsButton lang={lang} targets={[`address:${a}`]} />
          <WalletAuditButton lang={lang} label={['Check another wallet', '检查其他钱包']} />
        </div>
      </header>

      <section className="kpis kpis--4" aria-label={t('This address in the index', '索引中的这个地址')}>
        <div className="kpi">
          <p className="kpi__label">{t('Circuits held', '持有的电路')}</p>
          <p className="kpi__value">{fmt(sum.circuits)}</p>
          <p className="kpi__note">{asOf ? t(`As of block ${fmt(asOf)}`, `截至区块 ${fmt(asOf)}`) : t('From the snapshot', '来自快照')}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Eligible to badge', '可记录徽章')}</p>
          <p className="kpi__value">{fmt(eligibleOnPage)}</p>
          <p className="kpi__note">{t('Origin circuits & compliant processors', '起源电路与合规处理器')}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Badges on X Layer', '链上有效徽章')}</p>
          <p className="kpi__value">{fmt(activeBadges)}</p>
          <p className="kpi__note">{freeLaunch ? t('0 OKB during launch', '上线期 0 OKB') : t('Holder-bound on ZhenRegistry', 'ZhenRegistry 持有者绑定')}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Processors deployed', '部署的处理器')}</p>
          <p className="kpi__value">{fmt(sum.deployed)}</p>
          <p className="kpi__note">{t('Through the TapeOut factory', '通过 TapeOut 工厂')}</p>
        </div>
      </section>

      {sum.circuits === 0 && sum.deployed === 0 ? (
        <p className="panel-app empty">{t('This address holds no circuit and deployed no processor in the index.', '在索引中，这个地址没有持有电路，也没有部署处理器。')}</p>
      ) : null}

      {deployed.length > 0 ? (
        <section className="panel-app panel-app--flush" aria-labelledby="dep-h">
          <header className="panel-app__head" style={{ padding: 'var(--s-4) var(--s-5) 0' }}>
            <h2 id="dep-h">{t('Processors deployed', '部署的处理器')}</h2>
          </header>
          <table className="tbl tbl--dir">
            <thead>
              <tr>
                <th scope="col">{t('Processor', '处理器')}</th>
                <th scope="col">{t('Verdict', '检查结果')}</th>
                <th scope="col" className="num">
                  {t('Circuits', '电路')}
                </th>
                <th scope="col">{t('Badge', '链上徽章')}</th>
              </tr>
            </thead>
            <tbody>
              {deployed.map((p) => {
                const sub = processorSubject(p.address as Address).toLowerCase() as Hex
                const b = badges.get(sub)
                const href = l(pathFor({ kind: 'processor', address: p.address }))
                return (
                  <tr key={p.address}>
                    <td className="td-head">
                      <a href={href}>{p.name || t('Unnamed processor', '未命名处理器')}</a>
                      <span className="tbl__sub mono">{short(p.address)}</span>
                    </td>
                    <td data-label={t('Verdict', '检查结果')}>
                      <span className="heat-cell">
                        <Heat level={p.level} />
                        <span>{levelText(p.level, lang)}</span>
                      </span>
                    </td>
                    <td className="num" data-label={t('Circuits', '电路')}>{fmt(p.circuits)}</td>
                    <td className="td-wide" data-label={t('Badge', '链上徽章')}>
                      {b?.active && !b.revoked ? (
                        <span className="badge-tag badge-tag--on">{t('On X Layer', '已上链')}</span>
                      ) : b?.revoked ? (
                        <span className="badge-tag badge-tag--revoked">{t('Revoked', '已撤销')}</span>
                      ) : p.canBadge ? (
                        <a className="badge-tag badge-tag--cta" href={href}>
                          {freeLaunch ? t('Free launch badge', '免费记录徽章') : t('Record badge', '记录徽章')} →
                        </a>
                      ) : (
                        <span className="muted">{t('Not eligible', '不可记录')}</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      ) : null}

      {held.length > 0 ? (
        <section className="panel-app panel-app--flush" aria-labelledby="held-h">
          <header className="panel-app__head" style={{ padding: 'var(--s-4) var(--s-5) 0' }}>
            <h2 id="held-h">{t('Circuits held', '持有的电路')}</h2>
            <p>
              {t(
                'Open any circuit for its full verdict or to record a holder-bound seller badge on X Layer.',
                '打开任意电路查看完整检查结果，或为符合条件的电路在 X Layer 上记录持有者绑定徽章。',
              )}
            </p>
          </header>
          <table className="tbl tbl--dir">
            <thead>
              <tr>
                <th scope="col">{t('Circuit', '电路')}</th>
                <th scope="col">{t('Verdict', '检查结果')}</th>
                <th scope="col">{t('Netlist copies', '网表复用')}</th>
                <th scope="col">{t('Badge', '链上徽章')}</th>
              </tr>
            </thead>
            <tbody>
              {held.map((r) => {
                const sub = circuitSubject(r.processor as Address, r.id).toLowerCase() as Hex
                const b = badges.get(sub)
                const href = l(pathFor({ kind: 'circuit', processor: r.processor, id: r.id }))
                return (
                  <tr key={`${r.processor}-${r.id}`}>
                    <td className="td-head">
                      <a href={href}>
                        {r.processorName || t('Unnamed processor', '未命名处理器')} #{r.id}
                      </a>
                      <span className="tbl__sub mono">{r.id}.2.{r.idx}</span>
                    </td>
                    <td data-label={t('Verdict', '检查结果')}>
                      <span className="heat-cell">
                        <Heat level={r.level} />
                        <span>{levelText(r.level, lang)}</span>
                      </span>
                    </td>
                    <td data-label={t('Netlist copies', '网表复用')}>
                      {r.shared > 0 ? (
                        <span className="tag">{t(`Shared by ${fmt(r.shared)} more`, `另有 ${fmt(r.shared)} 个相同`)}</span>
                      ) : (
                        <span className="muted">{t('No public copy', '无公开副本')}</span>
                      )}
                    </td>
                    <td className="td-wide" data-label={t('Badge', '链上徽章')}>
                      {b?.active && !b.revoked ? (
                        <span className="badge-tag badge-tag--on">{t('On X Layer', '已上链')}</span>
                      ) : b?.revoked ? (
                        <span className="badge-tag badge-tag--revoked">{t('Revoked', '已撤销')}</span>
                      ) : b && !b.active ? (
                        <a className="badge-tag badge-tag--cta" href={href}>
                          {t('Re-record badge', '重新记录')} →
                        </a>
                      ) : r.canBadge ? (
                        <a className="badge-tag badge-tag--cta" href={href}>
                          {freeLaunch ? t('Free launch badge', '免费记录徽章') : t('Record badge', '记录徽章')} →
                        </a>
                      ) : (
                        <span className="muted">{t('Not eligible', '不可记录')}</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div style={{ padding: '0 var(--s-5) var(--s-4)' }}>
            <Pager base={`/a/${a}`} page={page} total={sum.circuits} size={PAGE_SIZE} lang={lang} />
          </div>
        </section>
      ) : null}
    </>
  )
}

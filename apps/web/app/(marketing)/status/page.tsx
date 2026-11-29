import type { Metadata } from 'next'
import { DocSection, ProtocolStandalonePage } from '@/components/DocPage'
import { getAlertStatusSummary } from '@/lib/alert-store'
import { ANCHOR_WARN_HOURS, anchorConfig, anchorExplorerUrl, anchorHistory, anchorState, blockAgeHours, onChainRoot } from '@/lib/anchor-chain'
import type { AnchorEvent } from '@/lib/anchor-chain'
import { i18n } from '@/lib/i18n'
import { getLiveDelta } from '@/lib/live-delta'
import { snapshotRoot } from '@/lib/merkle'
import { PRICING } from '@/lib/pricing'
import { holdersAsOf } from '@/lib/records'
import { readFee } from '@/lib/registry'
import { BUILDER_CODE, REGISTRY_ADDRESS, XLAYER_EXPLORER } from '@/lib/registry-abi'
import { pageMeta } from '@/lib/share'
import { fmt, indexStats } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Live status', '运行状态'),
    t(
      'Current X Layer index snapshot block, synced circuit counts, live ZhenRegistry badge fee and upstream data sources.',
      '当前 X Layer 索引快照区块、已同步电路数量、链上 ZhenRegistry 实时徽章费用及上游数据源状态。',
    ),
    '/status',
    lang,
  )
}

function formatRelativeAgo(iso: string, lang: 'en' | 'zh'): string {
  const sec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000))
  if (!Number.isFinite(sec)) return iso
  if (sec < 10) return lang === 'zh' ? '刚刚' : 'just now'
  if (sec < 60) return lang === 'zh' ? `${sec} 秒前` : `${sec} sec ago`
  if (sec < 3600) {
    const m = Math.floor(sec / 60)
    return lang === 'zh' ? `${m} 分钟前` : `${m} min ago`
  }
  if (sec < 86400) {
    const h = Math.floor(sec / 3600)
    return lang === 'zh' ? `${h} 小时前` : `${h} hr ago`
  }
  const d = Math.floor(sec / 86400)
  return lang === 'zh' ? `${d} 天前` : `${d}d ago`
}

export default async function StatusPage() {
  const { lang, t, l } = await i18n()
  const s = indexStats()
  const asOf = holdersAsOf()
  const [fee, delta, alertSummary] = await Promise.all([readFee(), getLiveDelta(), getAlertStatusSummary()])
  // Anchoring stays invisible until ZHEN_ANCHOR_ADDRESS names a deployed ZhenAnchor.
  const anchor = anchorConfig()
  const snapshot = anchor ? snapshotRoot() : undefined
  const [anchorChain, onChain, history] = anchor
    ? await Promise.all([anchorState(), snapshot ? onChainRoot(snapshot.snapshotBlock) : undefined, anchorHistory(50)])
    : [undefined, undefined, [] as AnchorEvent[]]
  const snapshotAnchored = snapshot !== undefined && onChain !== undefined && onChain === snapshot.root.toLowerCase()
  // Warn only when the latest snapshot is unanchored AND a chain-read age shows it has been live for a few hours.
  const snapshotAge = snapshot && !snapshotAnchored ? await blockAgeHours(snapshot.snapshotBlock) : undefined
  const staleAnchor = snapshot !== undefined && !snapshotAnchored && snapshotAge !== undefined && snapshotAge >= ANCHOR_WARN_HOURS
  // The newest root posted, for the header: no need to read the history table for it.
  const latest = history.reduce<AnchorEvent | undefined>((a, e) => (!a || e.blockNumber > a.blockNumber ? e : a), undefined)
  const latestIso = latest?.time ? new Date(latest.time * 1000).toISOString() : undefined

  return (
    <ProtocolStandalonePage
      eyebrow={t('System & chain state', '系统与链上状态')}
      title={t('Live Index & Registry Status', '索引与链上运行状态')}
      lead={t(
        'Snapshot height, holder transfer sync cursor and live ZhenRegistry configuration read directly from X Layer mainnet.',
        '快照区块高度、持有者转账同步进度，以及直接从 X Layer 主网读取的 ZhenRegistry 实时配置。',
      )}
      meta={[
        ...(latest
          ? [
              {
                label: t('Latest anchor', '最近锚定'),
                value: (
                  <a href={`${XLAYER_EXPLORER}/tx/${latest.txHash}`} rel="noopener noreferrer">
                    {latestIso ? `${latestIso.replace('T', ' ').slice(0, 16)} UTC · ${formatRelativeAgo(latestIso, lang)}` : t(`Snapshot ${fmt(latest.snapshotBlock)}`, `快照 ${fmt(latest.snapshotBlock)}`)}
                  </a>
                ),
              },
            ]
          : []),
        { label: t('Snapshot block', '快照区块'), value: fmt(s.block) },
        { label: t('Live chain head', '链上最新区块'), value: delta.headBlock ? fmt(delta.headBlock) : t('RPC timeout', 'RPC 超时') },
        { label: t('Badge fee', '当前徽章费用'), value: fee === undefined ? t('RPC timeout', 'RPC 超时') : fee === '0' ? t(`First ${PRICING.freeBadgesCap} badges free, then ${PRICING.badgeFeeAfterCapOkb} OKB`, `前 ${PRICING.freeBadgesCap} 枚徽章免费，之后 ${PRICING.badgeFeeAfterCapOkb} OKB`) : `${fee} OKB` },
        { label: t('Sync cadence', '同步机制'), value: t('Refreshed and anchored manually during the hackathon + live RPC check', '黑客松期间手动刷新并锚定 + 实时链上检查') },
      ]}
    >
      <div className="sp-banner">
        <span>
          <span className="sp-dot" aria-hidden="true" />
          {t('X Layer Mainnet (196) snapshot & public read APIs operational', 'X Layer 主网（196）快照与公开只读接口运行正常')}
        </span>
        <span className="mono">{t(`Block ${fmt(s.block)}`, `区块 ${fmt(s.block)}`)}</span>
      </div>

      {staleAnchor ? (
        <div className="sp-banner sp-banner--warn" role="alert">
          <span>
            <span className="sp-dot" aria-hidden="true" />
            {t(
              `Latest snapshot not anchored: block ${fmt(snapshot!.snapshotBlock)} was read ${Math.floor(snapshotAge ?? 0)} hours ago and its root has not been posted to ZhenAnchor. Verdict proofs for it cannot be checked against the chain until it is.`,
              `最新快照尚未锚定：区块 ${fmt(snapshot!.snapshotBlock)} 已读取 ${Math.floor(snapshotAge ?? 0)} 小时，其根尚未发布到 ZhenAnchor。在发布之前，无法对照链上数据检查该快照的结果证明。`,
            )}
          </span>
          <span className="mono">
            {anchorChain ? t(`Latest anchored block ${fmt(anchorChain.latestBlock)}`, `最近锚定区块 ${fmt(anchorChain.latestBlock)}`) : t('Anchor state unreadable', '锚定状态读取失败')}
          </span>
        </div>
      ) : null}

      <div className="doc-kpis">
        <div className="doc-kpi">
          <p className="doc-kpi__l">{t('Processors', '处理器')}</p>
          <p className="doc-kpi__v">{fmt(s.processors)}</p>
          <p className="doc-kpi__n">{t(`${fmt(s.nameGroups)} shared-name groups`, `${fmt(s.nameGroups)} 个重名分组`)}</p>
        </div>
        <div className="doc-kpi">
          <p className="doc-kpi__l">{t('Circuits indexed', '已索引电路')}</p>
          <p className="doc-kpi__v">{fmt(s.circuits)}</p>
          <p className="doc-kpi__n">{t(`${fmt(s.copies)} repeat an earlier netlist`, `${fmt(s.copies)} 个重复更早网表`)}</p>
        </div>
        <div className="doc-kpi">
          <p className="doc-kpi__l">{t('Distinct netlists', '不同网表数')}</p>
          <p className="doc-kpi__v">{fmt(s.uniqueNetlists)}</p>
          <p className="doc-kpi__n">{t(`${fmt(s.twinGroups)} functional twin groups`, `${fmt(s.twinGroups)} 组同行为网表`)}</p>
        </div>
      </div>

      <section className="sp-panel">
        <DocSection id="s1" num="01" title={t('Live registry & endpoints', '链上注册表与接口')}>
          <div className="doc-tbl-wrap">
            <table className="doc-tbl">
              <thead>
                <tr>
                  <th>{t('Surface', '服务')}</th>
                  <th>{t('Target', '目标')}</th>
                  <th>{t('Behaviour', '机制')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>ZhenRegistry (X Layer 196)</td>
                  <td className="mono">
                    <a href={`${XLAYER_EXPLORER}/address/${REGISTRY_ADDRESS}`} rel="noopener noreferrer">
                      {REGISTRY_ADDRESS.slice(0, 10)}…{REGISTRY_ADDRESS.slice(-8)}
                    </a>
                  </td>
                  <td>{t('Live fee() and isVerified() checks; 60s server cache with 2.5s timeout.', '实时读取 fee() 与 isVerified()；服务端缓存 60 秒，超时 2.5 秒。')}</td>
                </tr>
                <tr>
                  <td>ERC-8021 Builder Code</td>
                  <td className="mono">{BUILDER_CODE}</td>
                  <td>{t('Appended as calldata suffix on badge transactions for X Layer attribution.', '在徽章上链交易末尾附加 Builder Code 用于 X Layer 归因。')}</td>
                </tr>
                <tr>
                  <td>Check JSON API</td>
                  <td className="mono">GET /api/v1/check</td>
                  <td>{t('Reads SQLite snapshot first, with live X Layer RPC fallback for newly taped circuits.', '优先读取 SQLite 快照，新流片电路自动回退到 X Layer 实时 RPC 检查。')}</td>
                </tr>
                <tr>
                  <td>Badge SVG Shield</td>
                  <td className="mono">GET /api/v1/badge/svg</td>
                  <td>{t('Live X Layer badge SVG for listings and docs.', '用于交易挂单和文档的实时链上徽章 SVG。')}</td>
                </tr>
                <tr>
                  <td>{t('On-chain badge directory', '链上徽章目录')}</td>
                  <td className="mono"><a href={l('/badges')}>/badges</a></td>
                  <td>{t('Indexed ZhenRegistry attestations with live ownerOf() status.', '已索引的 ZhenRegistry 链上徽章与实时持有者状态。')}</td>
                </tr>
                <tr>
                  <td>{t('Local untaped check', '本地未流片检查')}</td>
                  <td className="mono"><a href={l('/check')}>/check</a></td>
                  <td>{t('Compiles canvas JSON and TAP-02 hex in browser via @zhen/core.', '在浏览器本地通过 @zhen/core 编译画布 JSON 与网表。')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </DocSection>
      </section>

      <section className="sp-panel">
        <DocSection id="s2" num="02" title={t('Index cursors & upstream sources', '同步进度与上游数据源')}>
          <div className="doc-tbl-wrap">
            <table className="doc-tbl">
              <thead>
                <tr>
                  <th>{t('Metric', '指标')}</th>
                  <th className="num">{t('Value', '数值')}</th>
                  <th>{t('Notes', '说明')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{t('Last full sync block', '最近同步区块')}</td>
                  <td className="mono num">{fmt(s.block)}</td>
                  <td>{t('Pinned height of processors, netlists and fingerprints.', '处理器、网表与行为指纹读取时的统一区块。')}</td>
                </tr>
                <tr>
                  <td>{t('Transfer scan cursor', '转账扫描至区块')}</td>
                  <td className="mono num">{asOf ? fmt(asOf) : '-'}</td>
                  <td>{t('Forward ERC-721 Transfer log scan for current holders.', '用于更新当前持有者的前向 Transfer 日志扫描进度。')}</td>
                </tr>
                <tr>
                  <td>{t('FabX PoD designs evaluated', '已评估 PoD 设计')}</td>
                  <td className="mono num">{fmt(s.podDesigns)}</td>
                  <td>{t(`${fmt(s.podFailing)} fail their task test vectors.`, `其中 ${fmt(s.podFailing)} 个未通过任务测试向量。`)}</td>
                </tr>
                <tr>
                  <td>{t('FAB-Genisis look-alike processors', '与 FAB-Genisis 重名处理器')}</td>
                  <td className="mono num">{fmt(s.podLookalikes)}</td>
                  <td>{t('Processors using the FabX PoD name from other deployers.', '其他部署者创建的同名处理器。')}</td>
                </tr>
                <tr>
                  <td>{t('Live post-snapshot delta (60s cache)', '快照后实时增量（60 秒缓存）')}</td>
                  <td className="mono num">
                    {delta.reachable
                      ? `+${fmt(delta.newProcessorsCount)} proc · +${fmt(delta.newPodCircuitsCount)} PoD`
                      : t('Offline', '离线')}
                  </td>
                  <td>
                    {delta.headBlock
                      ? t(
                          `Chain head ${fmt(delta.headBlock)} (${fmt(delta.blockLag ?? 0)} blocks ahead of snapshot).`,
                          `链上最新区块 ${fmt(delta.headBlock)}（领先快照 ${fmt(delta.blockLag ?? 0)} 个区块）。`,
                        )
                      : t('Fallback to snapshot when RPC is unreachable.', 'RPC 不可达时回退到快照。')}
                  </td>
                </tr>
                <tr>
                  <td>{t('Watchlist alert sweep', '关注提醒轮询')}</td>
                  <td className="mono num">{fmt(alertSummary.stats.alertsSentTotal)} {t('sent', '已发送')}</td>
                  <td>
                    {alertSummary.stats.lastRunAt ? (
                      <>
                        {t('Last run ', '最近运行 ')}
                        <time dateTime={alertSummary.stats.lastRunAt} title={alertSummary.stats.lastRunAt}>
                          {formatRelativeAgo(alertSummary.stats.lastRunAt, lang)}
                        </time>
                        {alertSummary.stats.lastCheckedBlock && alertSummary.stats.lastCheckedBlock > 0
                          ? t(` at block ${fmt(alertSummary.stats.lastCheckedBlock)}`, `（区块 ${fmt(alertSummary.stats.lastCheckedBlock)}）`)
                          : null}
                        {t(
                          ` · ${alertSummary.telegramWatches} TG ${alertSummary.telegramWatches === 1 ? 'watch' : 'watches'} · ${alertSummary.webhooks} ${alertSummary.webhooks === 1 ? 'webhook' : 'webhooks'} · ${alertSummary.pendingRetries} ${alertSummary.pendingRetries === 1 ? 'retry' : 'retries'} queued.`,
                          ` · ${alertSummary.telegramWatches} 个 TG 关注 · ${alertSummary.webhooks} 个 Webhook · ${alertSummary.pendingRetries} 个待重试。`,
                        )}
                      </>
                    ) : (
                      t(
                        `${alertSummary.telegramWatches} TG ${alertSummary.telegramWatches === 1 ? 'watch' : 'watches'} · ${alertSummary.webhooks} ${alertSummary.webhooks === 1 ? 'webhook' : 'webhooks'}.`,
                        `${alertSummary.telegramWatches} 个 TG 关注 · ${alertSummary.webhooks} 个 Webhook。`,
                      )
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul>
            <li>
              <strong>{t('TapeOut Processor Factory:', 'TapeOut 处理器工厂：')}</strong>{' '}
              <code>0x1f09daefa827f02cbb40967cc91b259763760761</code> ({t('X Layer mainnet, chain 196', 'X Layer 主网，链 196')})
            </li>
            <li>
              <strong>{t('FabX PoD API:', 'FabX PoD 接口：')}</strong> <code>https://api.fabx.tech</code>
            </li>
          </ul>
        </DocSection>
      </section>
      {anchor ? (
        <section className="sp-panel">
          <DocSection id="s3" num="03" title={t('Index anchoring', '索引锚定')}>
            <div className="doc-tbl-wrap">
              <table className="doc-tbl">
                <thead>
                  <tr>
                    <th>{t('Metric', '指标')}</th>
                    <th className="num">{t('Value', '数值')}</th>
                    <th>{t('Notes', '说明')}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{t('Anchor contract', '锚定合约')}</td>
                    <td className="mono num">
                      <a href={anchorExplorerUrl(anchor.address)} rel="noopener noreferrer">
                        {anchor.address.slice(0, 10)}…{anchor.address.slice(-8)}
                      </a>
                    </td>
                    <td>{t('Append-only log of Merkle roots of the index.', '只增不改的索引 Merkle 根记录。')}</td>
                  </tr>
                  <tr>
                    <td>{t('Latest anchored snapshot', '最近锚定的快照')}</td>
                    <td className="mono num">{anchorChain ? fmt(anchorChain.latestBlock) : t('RPC timeout', 'RPC 超时')}</td>
                    <td>{anchorChain ? t(`${fmt(anchorChain.count)} ${anchorChain.count === 1 ? 'root' : 'roots'} anchored in total.`, `累计锚定 ${fmt(anchorChain.count)} 个根。`) : ''}</td>
                  </tr>
                  <tr>
                    <td>{t('This snapshot’s root', '当前快照的根')}</td>
                    <td className="mono num" title={snapshot?.root}>{snapshot ? `${snapshot.root.slice(0, 10)}…${snapshot.root.slice(-6)}` : '-'}</td>
                    <td>
                      {snapshot
                        ? snapshotAnchored
                          ? t(`Anchored for block ${fmt(snapshot.snapshotBlock)}.`, `已为区块 ${fmt(snapshot.snapshotBlock)} 锚定。`)
                          : t(`Not anchored yet for block ${fmt(snapshot.snapshotBlock)}.`, `区块 ${fmt(snapshot.snapshotBlock)} 尚未锚定。`)
                        : t('This snapshot has no Merkle tree.', '这个快照没有 Merkle 树。')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            {history.length > 0 ? (
              <div className="doc-tbl-wrap">
                <table className="doc-tbl">
                  <caption>{t('Anchor history: every root posted to ZhenAnchor', '锚定历史：发布到 ZhenAnchor 的每个根')}</caption>
                  <thead>
                    <tr>
                      <th>{t('Snapshot block', '快照区块')}</th>
                      <th>{t('Root', '根')}</th>
                      <th>{t('Anchored in block', '锚定所在区块')}</th>
                      <th>{t('Time (UTC)', '时间 (UTC)')}</th>
                      <th>{t('Transaction', '交易')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((e) => (
                      <tr key={e.txHash}>
                        <td>{fmt(e.snapshotBlock)}</td>
                        <td>
                          <code>{e.root.slice(0, 14)}…{e.root.slice(-8)}</code>
                        </td>
                        <td>{fmt(e.blockNumber)}</td>
                        <td>{e.time ? new Date(e.time * 1000).toISOString().replace('T', ' ').slice(0, 16) : '—'}</td>
                        <td>
                          <a href={`${XLAYER_EXPLORER}/tx/${e.txHash}`} rel="noopener noreferrer">
                            {e.txHash.slice(0, 10)}…
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </DocSection>
        </section>
      ) : null}
    </ProtocolStandalonePage>
  )
}

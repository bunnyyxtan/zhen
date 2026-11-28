import type { Metadata } from 'next'
import { DocPage, DocSection } from '@/components/DocPage'
import { i18n } from '@/lib/i18n'
import { deepCheckPaid, getLaunchSwitch, pricingMode } from '@/lib/launch-switch'
import { PRICING } from '@/lib/pricing'
import { pageMeta } from '@/lib/share'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Docs overview', '文档总览'),
    t(
      'How Zhen indexes TapeOut on X Layer, three ways to run a check, scope boundaries and pricing.',
      'Zhen 如何索引 X Layer 上的 TapeOut 数据、三种检查方式、边界说明与免费承诺。',
    ),
    '/docs',
    lang,
  )
}

export default async function DocsOverviewPage() {
  const { t, l } = await i18n()
  const sw = await getLaunchSwitch()
  const toc = [
    { id: 's1', label: t('What Zhen indexes', '索引内容') },
    { id: 's2', label: t('Three ways to check', '三种检查方式') },
    { id: 's3', label: t('Scope & limits', '边界与限制') },
    { id: 's4', label: t('Pricing & free commitment', '定价与免费承诺') },
  ]

  return (
    <DocPage
      current="/docs"
      title={t('Zhen Documentation Overview', 'Zhen 文档总览')}
      lead={t(
        'Deterministic verification for TapeOut circuits, processors and FabX PoD tasks on X Layer mainnet.',
        '针对 X Layer 主网 TapeOut 电路、处理器与 FabX PoD 任务的确定性链上比对工具。',
      )}
      meta={[
        { label: t('Network', '网络'), value: 'X Layer (196)' },
        { label: t('Index refresh', '索引刷新'), value: t('Refreshed and anchored manually during the hackathon + live RPC check', '黑客松期间手动刷新并锚定 + 实时链上检查') },
        { label: t('Buyer cost', '买家费用'), value: t('Free', '永久免费') },
        { label: t('License', '开源协议'), value: 'MIT' },
      ]}
      toc={toc}
    >
      <DocSection id="s1" num="01" title={t('What Zhen indexes', '索引内容')}>
        <p>
          {t(
            'Zhen reads public X Layer chain state from the TapeOut processor factory and pairs it with public FabX Proof-of-Design task data. Every check is deterministic and reproducible from public data.',
            'Zhen 读取 X Layer 上 TapeOut 处理器工厂的公开链上状态，并结合 FabX Proof-of-Design 公开任务数据进行比对。每项结论均可由公开数据确定性复现。',
          )}
        </p>
        <ul>
          <li>
            <strong>{t('Processors & deployers:', '处理器与部署者：')}</strong>{' '}
            {t(
              'Every processor contract created by the TapeOut factory, along with its normalized name and creation transaction sender.',
              '索引 TapeOut 工厂创建的全部处理器合约、归一化名称及创建交易发送者地址。',
            )}
          </li>
          <li>
            <strong>{t('Circuits & netlists:', '电路与网表字节：')}</strong>{' '}
            {t(
              'Every taped-out TAP-02 netlist, its keccak256 netlistId, its 32-lane @zhen/core behaviour fingerprint, and its current ERC-721 holder.',
              '索引全部已流片 TAP-02 网表、keccak256 netlistId、32 路并行 @zhen/core 行为指纹及当前持有者。',
            )}
          </li>
          <li>
            <strong>{t('FabX PoD tasks:', 'FabX PoD 任务：')}</strong>{' '}
            {t(
              'Hardware gate cost C = (NAND + 6 * LATCH) * max(depth, 1)^3, test-vector pass status, and start-block tie-break ranking.',
              '计算硬件成本 C = (NAND + 6 * LATCH) * max(depth, 1)^3，校验任务测试向量并按开始区块排序。',
            )}
          </li>
        </ul>
      </DocSection>

      <DocSection id="s2" num="02" title={t('Three ways to check', '三种检查方式')}>
        <ul>
          <li>
            <strong>{t('Lookup by address, name or circuit ID:', '按地址、名称或电路编号查询：')}</strong>{' '}
            {t('Paste any TapeOut name (such as 1961.2.323), processor address, circuit URL or netlistId on ', '在 ')}
            <a href={l('/check')}>{t('/check', '/check')}</a>
            {t(' or query ', ' 粘贴任意 TapeOut 名称（如 1961.2.323）、处理器地址、电路链接或 netlistId，或调用 ')}
            <a href={l('/docs/api')}>GET /api/v1/check</a>.
          </li>
          <li>
            <strong>{t('Local untaped design check:', '未流片设计本地检查：')}</strong>{' '}
            {t(
              'Drop a tapeout-circuit.json canvas export or raw TAP-02 hex on /check. @zhen/core compiles, hashes and fingerprints the circuit inside your browser so raw bytes never leave your device.',
              '在 /check 拖入 tapeout-circuit.json 画布导出或原始 TAP-02 十六进制。@zhen/core 在浏览器本地完成编译与哈希，原始字节不会离开你的设备。',
            )}
          </li>
        </ul>
        <p>
          {t('Continue to ', '继续阅读：')}
          <a href={l('/docs/checks')}>{t('Checks & finding codes', '检查机制与代码')}</a>
          {' · '}
          <a href={l('/docs/api')}>{t('HTTP API', 'HTTP 接口文档')}</a>
          {' · '}
          <a href={l('/docs/badges')}>{t('On-chain badges', '链上徽章与合约')}</a>
        </p>
      </DocSection>

      <DocSection id="s3" num="03" title={t('Scope & limits', '边界与限制')}>
        <p className="doc-note" data-tone="danger">
          {t(
            'Zhen never states that a circuit is risk-free, warranted or exclusive. "No issues found in these checks" means only that public X Layer data at checkedAtBlock showed no recorded problem.',
            'Zhen 从不声称电路没有风险、受背书或全网仅此一份。“这些检查没有发现问题”仅表示截至 checkedAtBlock 的公开链上数据未检出上述问题。',
          )}
        </p>
        <ul>
          <li>
            <strong>{t('Sealed FabX commitments:', '未公开的 FabX 承诺：')}</strong>{' '}
            {t(
              'Miners submit commitDesign(processor, hash) before reveal. An earlier commitment can be revealed after your check.',
              '矿工在公开前会先提交密封哈希，更早的提交可能在检查之后才公开。',
            )}
          </li>
          <li>
            <strong>{t('Off-chain & other chains:', '链下与其他网络：')}</strong>{' '}
            {t(
              'Zhen indexes X Layer (chain 196) only. Private files, chat transfers and other chains are outside the index.',
              'Zhen 仅索引 X Layer（链 196）。私下发送的文件、聊天记录及其他链上的部署不在索引范围内。',
            )}
          </li>
          <li>
            <strong>{t('Snapshot block vs. chain head:', '快照区块与最新区块：')}</strong>{' '}
            {t(
              'Every verdict carries checkedAtBlock. Always compare it with the current X Layer head; ZhenRegistry.isVerified also checks live ownerOf on-chain.',
              '每份结果均附带 checkedAtBlock。请在链上确认时与最新区块对比；ZhenRegistry.isVerified 同时在链上实时读取 ownerOf。',
            )}
          </li>
        </ul>
      </DocSection>

      <DocSection id="s4" num="04" title={t('Pricing & free commitment', '定价与免费承诺')}>
        <p>
          {pricingMode(sw) === 'deep-only'
            ? t(
                `Zhen stays free for people on the web, and /check is free for everyone. Signed deep checks cost $${PRICING.deepCheckUsd} ${PRICING.tokenSymbol} per call via OKX x402 on X Layer.`,
                `Zhen 网页端对人类永久免费，/check 对所有人免费。签名深度检查通过 OKX x402 在 X Layer 按次收费 $${PRICING.deepCheckUsd} ${PRICING.tokenSymbol}。`,
              )
            : sw.paymentsEnabled
            ? t(
                'Zhen stays free for people on the web. Automated machines get 100 free API checks/day, then pay per call in USD₮0 via OKX x402 on X Layer.',
                'Zhen 网页端对人类永久免费。机器调用每日免费 100 次，超出后通过 OKX x402 在 X Layer 按次支付 USD₮0。',
              )
            : t(
                'Free during launch: all API checks are currently free while the launch switch is off. Human verdict pages stay free forever.',
                '上线期免费：当前支付开关处于关闭状态，全部接口免费开放。人类浏览检查结果页面永久免费。',
              )}
        </p>
        <div className="doc-tbl-wrap">
          <table className="doc-tbl">
            <thead>
              <tr>
                <th>{t('Tier', '层级')}</th>
                <th>{t('Audience', '适用对象')}</th>
                <th>{t('Price', '价格')}</th>
                <th>{t('Notes', '说明')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t('Web & verdict pages', '网页与结果页面')}</td>
                <td>{t('People', '人类用户')}</td>
                <td className="mono">{PRICING.humanWeb}</td>
                <td>{t('Every verdict page, /check, /watch, and on-chain badge read.', '全部结果页面、检查页、关注列表与链上徽章读取。')}</td>
              </tr>
              <tr>
                <td>{t('Standard Check API', '标准检查接口')}</td>
                <td>{t('Bots & marketplaces', '机器人与交易市场')}</td>
                <td className="mono">{sw.paymentsEnabled ? `$${PRICING.standardCheckUsd} ${PRICING.tokenSymbol}` : t('Free', '免费')}</td>
                <td>{sw.paymentsEnabled ? t(`${PRICING.freeDailyChecks} free checks/day per IP or wallet, then $${PRICING.standardCheckUsd} ${PRICING.tokenSymbol} via x402 (eip155:196).`, `每 IP 或钱包每日免费 ${PRICING.freeDailyChecks} 次，超出后 $${PRICING.standardCheckUsd} ${PRICING.tokenSymbol} (x402)。`) : t('No charge and no daily cap enforced right now. A quota and per-call price apply only if the global payments switch is turned on.', '当前不收费，也不执行每日上限。仅在全局支付开关开启后才有额度与单价。')}</td>
              </tr>
              <tr>
                <td>{t('Signed Deep Check', '签名深度检查')}</td>
                <td>{t('Agents & integrators', 'AI 代理与集成方')}</td>
                <td className="mono">{deepCheckPaid(sw) ? `$${PRICING.deepCheckUsd} ${PRICING.tokenSymbol}` : t('Free', '免费')}</td>
                <td>{t(`$${PRICING.deepCheckUsd} ${PRICING.tokenSymbol} per call via x402: live ownerOf + badge state + EIP-712 signed receipt.`, `$${PRICING.deepCheckUsd} ${PRICING.tokenSymbol}/次 (x402)：含实时持有者、徽章状态与 EIP-712 签名回执。`)}</td>
              </tr>
              <tr>
                <td>{t('Seller badge', '卖家上链徽章')}</td>
                <td>{t('Current holder / deployer', '当前持有者 / 部署者')}</td>
                <td className="mono">{t(`First ${PRICING.freeBadgesCap} free, then ${PRICING.badgeFeeAfterCapOkb} OKB`, `前 ${PRICING.freeBadgesCap} 个免费，之后 ${PRICING.badgeFeeAfterCapOkb} OKB`)}</td>
                <td>{t('Gas only for first 25 badges; lapses automatically when a circuit transfers.', '前 25 枚仅需 gas；电路转手后自动失效。')}</td>
              </tr>
              <tr>
                <td>{t('Watchlist alerts', '推送提醒')}</td>
                <td>{t('Miners, sellers & agents', '矿工、卖家与代理')}</td>
                <td className="mono">{t('Free within caps', '限额内免费')}</td>
                <td>{t(`Up to ${PRICING.freeTelegramWatchesPerChat} watches/chat (Telegram), ${PRICING.freeWebhooksPerAddress} webhooks/address, and open RSS/JSON feeds. ${PRICING.alertsStatus}.`, `每个 Telegram 会话最多 ${PRICING.freeTelegramWatchesPerChat} 个关注、每个地址最多 ${PRICING.freeWebhooksPerAddress} 个 Webhook，RSS/JSON 订阅永久开放。${PRICING.alertsStatus}。`)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </DocSection>
    </DocPage>
  )
}

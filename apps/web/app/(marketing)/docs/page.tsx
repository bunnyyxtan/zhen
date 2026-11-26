import type { Metadata } from 'next'
import { DocPage, DocSection } from '@/components/DocPage'
import { i18n } from '@/lib/i18n'
import { pageMeta } from '@/lib/share'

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
        { label: t('Index refresh', '索引刷新'), value: t('Daily 03:17 UTC + live RPC fallback', '每日 03:17 UTC + 实时链上回退') },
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
          <li>
            <strong>{t('Standalone DeWEB reader:', '独立静态读取器：')}</strong>{' '}
            {t(
              'A zero-build single-file reader (deweb/index.html) queries ZhenRegistry directly on X Layer RPC with no backend dependency.',
              '单文件零构建读取器（deweb/index.html）可直接通过 X Layer RPC 读取 ZhenRegistry 合约状态，无需后端服务器。',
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
          {t(
            'Buyers never pay to verify. Every verdict page, /api/v1/check, /api/v1/badge/svg and on-chain ZhenRegistry read remains permanently free.',
            '买家验证永远免费。所有结果页面、/api/v1/check、/api/v1/badge/svg 以及 ZhenRegistry 链上只读接口长期免费开放。',
          )}
        </p>
        <div className="doc-tbl-wrap">
          <table className="doc-tbl">
            <thead>
              <tr>
                <th>{t('Tier', '层级')}</th>
                <th>{t('Payer', '付费方')}</th>
                <th>{t('Price', '价格')}</th>
                <th>{t('Notes', '说明')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t('Checks & API', '检查与公共 API')}</td>
                <td>{t('Buyers & public', '买家与公众')}</td>
                <td className="mono">{t('Free', '免费')}</td>
                <td>{t('Every verdict page, JSON API and on-chain badge read.', '包含全部结果页面、JSON 接口及链上徽章读取。')}</td>
              </tr>
              <tr>
                <td>{t('Seller badge', '卖家上链徽章')}</td>
                <td>{t('Current holder / deployer', '当前持有者 / 部署者')}</td>
                <td className="mono">{t('0 OKB launch (then 0.001 OKB)', '上线期 0 OKB（之后 0.001 OKB）')}</td>
                <td>{t('Free until 2027-02-19 or 50 badges, whichever comes first (gas only); lapses automatically when a circuit transfers.', '在 2027-02-19 或满 50 枚徽章前免费（以先到为准，仅需 gas）；电路转手后自动失效。')}</td>
              </tr>
              <tr>
                <td>{t('High-volume integrator', '高频集成方')}</td>
                <td>{t('Marketplaces & bots', '交易市场与机器人')}</td>
                <td className="mono">$0.01 / call (&gt;15k/day)</td>
                <td>{t('Free up to 15,000 calls/day; metered x402 stablecoin billing planned for high-volume integrators.', '每日 15,000 次以内免费；超出部分规划采用 x402 按次计费。')}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </DocSection>
    </DocPage>
  )
}

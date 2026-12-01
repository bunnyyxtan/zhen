import type { Metadata } from 'next'
import { DocPage, DocSection } from '@/components/DocPage'
import { i18n } from '@/lib/i18n'
import { pageMeta } from '@/lib/share'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Checks & finding codes', '检查机制与代码'),
    t(
      'Netlist hashing, 32-lane @zhen/core behaviour fingerprinting, FabX PoD cost formula, and every verdict finding code.',
      '网表哈希、32 路 @zhen/core 行为指纹、FabX PoD 成本公式以及全部检查代码说明。',
    ),
    '/docs/checks',
    lang,
  )
}

export default async function DocsChecksPage() {
  const { t } = await i18n()
  const toc = [
    { id: 's1', label: t('Four verification signals', '四项验证信号') },
    { id: 's2', label: t('Canonical verdict hash', '规范结果哈希') },
    { id: 's3', label: t('Finding code reference', '全部结果代码参考') },
  ]

  const findings: readonly [string, string, string, string][] = [
    ['ORIGIN', 'info', t('Provenance', '溯源'), t('First public tape-out of this netlist on X Layer (carries sealed-commitment scope note).', '该网表在 X Layer 上的首次公开流片（附带密封提交范围说明）。')],
    ['REFERENCE_DESIGN', 'info', t('Provenance', '溯源'), t('Passing PoD design matching the task published reference cost (C = Cref); neutral baseline.', '通过测试向量且成本等于任务公布参考成本（C = Cref）的公开基线设计。')],
    ['COMMON_TEMPLATE', 'info', t('Provenance', '溯源'), t('Starter or reference circuit held across >= 10 wallets and >= 2 processors (or outside PoD).', '在 >= 10 个钱包与 >= 2 个处理器（或非 PoD）间复用的公开起始/示例电路。')],
    ['OWN_REMINT', 'info', t('Provenance', '溯源'), t('The wallet that minted the first public tape-out of this design minted it again; not a copy. Decided by the minting wallet, so selling the first circuit does not change it.', '铸造了该设计首次公开流片的钱包再次铸造；不是副本。以铸造钱包为准，转手第一个电路不会改变结果。')],
    ['TRIVIAL_DESIGN', 'info', t('Provenance', '溯源'), t('Design of 4 gates or fewer: too simple for a match to show copying.', '不超过 4 个门的设计：过于简单，相同不能说明是复制。')],
    ['DUPLICATE', 'caution', t('Provenance', '溯源'), t('Same netlist bytes as an earlier origin circuit, with neutral holder concentration.', '与更早的起源电路网表字节完全相同，并附带中性钱包集中度统计。')],
    ['ALREADY_TAPED_OUT', 'caution', t('Provenance', '溯源'), t('Bare netlist bytes already exist in the X Layer index.', '未流片网表的字节已经存在于 X Layer 索引中。')],
    ['NO_MATCH', 'info', t('Index', '索引'), t('No public exact or functional match found at the snapshot block.', '截至快照区块，未发现公开的完全相同或同行为电路。')],
    [
      'SAME_FUNCTION',
      t('info (first design) / caution (later)', 'info（最早设计）/ caution（后续）'),
      t('Logic', '逻辑'),
      t(
        'Different wiring, identical truth table or 16,384-vector behaviour. Earliest design gets info; later ones get caution.',
        '接线不同，但完整真值表或 16,384 组测试向量行为一致。最早设计记为 info，后续出现的记为 caution。',
      ),
    ],
    ['OFFICIAL_PROCESSOR', 'info', t('Processor', '处理器'), t('Matches the known FabX PoD processor (FAB-Genisis).', '匹配已知的 FabX PoD 处理器（FAB-Genisis）。')],
    ['IMPERSONATES_KNOWN', 'danger', t('Processor', '处理器'), t('Same name as a known processor, different deployer. The evidence is the deployer, not intent.', '与已知处理器同名，但部署者不同。依据是部署者，而不是意图。')],
    ['NAME_CONTAINS_KNOWN', 'caution', t('Processor', '处理器'), t('Its name contains a known processor name, from a different deployer.', '名称包含已知处理器的名称，但部署者不同。')],
    ['NAME_DEPLOYER_LOOKALIKES', 'caution', t('Processor', '处理器'), t('The same deployer also deployed processors that reuse a known name.', '同一部署者还部署了沿用已知名称的处理器。')],
    ['NAME_CLEAR', 'info', t('Processor', '处理器'), t('No other processor shares the name, and it does not contain a known processor name.', '没有其他处理器使用这个名称，名称也不包含已知处理器的名称。')],
    ['NAME_SHARED_EARLIER', 'caution', t('Processor', '处理器'), t('Shares a normalized name with an earlier processor from another deployer.', '与更早部署的处理器名称相同，来自其他部署者。')],
    ['NAME_SHARED_LATER', 'info', t('Processor', '处理器'), t('First to use this normalized name; later processors share it.', '最先使用该名称，之后有其他处理器重名。')],
    ['SAME_DEPLOYER', 'info', t('Processor', '处理器'), t('Same deployer wallet operates another processor with this name.', '同一部署者钱包还部署了其他同名处理器。')],
    ['NO_CIRCUITS', 'info', t('Processor', '处理器'), t('Zero circuits minted on the processor at snapshot block.', '截至快照区块，该处理器还没有电路。')],
    ['POD_LEADER', 'info', t('Mining', '挖矿'), t('Lowest-cost revealed design passing FabX test vectors for its task.', '通过 FabX 测试向量且已公开设计中成本最低。')],
    ['POD_REFERENCE_COST', 'info', t('Mining', '挖矿'), t('Runs at the task published reference cost (C = Cref); neutral baseline.', '以任务公布的参考成本（C = Cref）运行，属于中性参考基线。')],
    ['POD_NOT_BEST', 'info', t('Mining', '挖矿'), t('Passes vectors, but a lower-cost design already leads the task.', '通过测试向量，但已有成本更低的设计领先。')],
    ['POD_TIE_LOST', 'info', t('Mining', '挖矿'), t('Tie-loss risk: equal cost to the leader, but started at a later block.', '同分落后风险：成本与领先者相同，但开始区块更晚。')],
    ['POD_FAILS_VECTORS', 'caution', t('Mining', '挖矿'), t('Fails one or more FabX test vectors; earns no task bonus.', '未通过 FabX 测试向量，无法获得任务奖励。')],
    ['POD_INELIGIBLE_REF', 'caution', t('Mining', '挖矿'), t('Contains REF opcodes, which FabX excludes from PoD mining.', '包含 REF 指令，不符合 FabX PoD 挖矿条件。')],
  ]

  return (
    <DocPage
      current="/docs/checks"
      title={t('Checks & Finding Codes', '检查机制与代码')}
      lead={t(
        'How Zhen computes netlist identities, bit-sliced behaviour fingerprints, PoD hardware scores, and canonical verdict hashes.',
        'Zhen 如何计算网表标识、32 路并行行为指纹、PoD 硬件得分与规范结果哈希。',
      )}
      meta={[
        { label: t('Format', '网表格式'), value: 'TAP-02' },
        { label: t('Vectors', '向量数'), value: '16,384 (ZHN1)' },
        { label: t('Finding codes', '代码总数'), value: String(findings.length) },
      ]}
      toc={toc}
    >
      <DocSection id="s1" num="01" title={t('Four verification signals', '四项验证信号')}>
        <ul>
          <li>
            <strong>{t('Exact netlist identity:', '精确网表标识：')}</strong>{' '}
            {t(
              'Computed as keccak256(abi.encodePacked(uint32 nIn, uint32 nOut, bytes netlist)). Matches identical netlist bytes across every circuit and processor on X Layer.',
              '按 keccak256(abi.encodePacked(uint32 nIn, uint32 nOut, bytes netlist)) 计算，用于跨处理器比对完全相同的字节。',
            )}
          </li>
          <li>
            <strong>{t('Behavioural fingerprint:', '行为指纹：')}</strong>{' '}
            {t(
              '@zhen/core bit-slices 32 lanes per pass. Combinational circuits up to 20 inputs get an exhaustive truth-table hash; larger or sequential circuits run 16,384 deterministic ZHN1 test vectors.',
              '@zhen/core 每次并行模拟 32 路输入。不超过 20 个输入的组合逻辑计算完整真值表哈希；更大或含锁存器的电路运行 16,384 组确定性 ZHN1 向量。',
            )}
          </li>
          <li>
            <strong>{t('FabX PoD cost & ranking:', 'FabX PoD 成本与排名：')}</strong>{' '}
            {t(
              'Computes C = (NAND + 6 * LATCH) * max(depth, 1)^3, executes every mined design against FabX task vectors, and breaks equal-cost ties by earliest start block.',
              '按 C = (NAND + 6 * LATCH) * max(depth, 1)^3 计算成本，使用 FabX 测试向量逐一运行，同成本时按更早的开始区块排序。',
            )}
          </li>
          <li>
            <strong>{t('Processor deployer identity:', '处理器部署者核验：')}</strong>{' '}
            {t(
              'Normalizes processor names (NFKC, stripped punctuation and whitespace) and resolves each creation transaction sender so look-alikes are separated from same-deployer redeploys.',
              '对处理器名称做 NFKC 归一化并定位创建交易发送者，区分同一部署者重部署与不同部署者重名。',
            )}
          </li>
        </ul>
      </DocSection>

      <DocSection id="s2" num="02" title={t('Canonical verdict hash', '规范结果哈希')}>
        <p>
          {t(
            'Every verdict derives its headline level (clear, caution, danger) from its highest-severity public finding and hashes the sorted JSON payload into a 32-byte keccak256 verdictHash.',
            '每份检查结果根据最高严重度给出级别（clear、caution、danger），并对排序后的规范 JSON 计算 32 字节 keccak256 verdictHash。',
          )}
        </p>
        <p>
          {t(
            'Two hashes, on purpose. The engine hash (verdictHash in the JSON, signed into badges and receipts) is the v1 hash (code, severity, data) over every finding Zhen computed, including any it hides from the public view. The Merkle proof uses a second hash, the public proof hash (proof.verdictHash, scheme zhen-merkle-v2), over the public verdict only. To verify a proof, recompute the public proof hash from the verdict you see. When no finding is hidden, the engine hash equals the v1 hash of the visible findings, so the two differ only by v1 versus v2 (v2 also covers titles and details).',
            '有意保留两个哈希。引擎哈希（JSON 中的 verdictHash，写入徽章与回执签名）是对 Zhen 计算出的全部发现（含不对公众显示的）做 v1 哈希（code、severity、data）。Merkle 证明使用第二个哈希，即公开证明哈希（proof.verdictHash，方案 zhen-merkle-v2），只覆盖公开结果。验证证明时，请根据你看到的结果重新计算公开证明哈希。没有隐藏发现时，引擎哈希等于可见发现的 v1 哈希，两者的区别只是 v1 与 v2（v2 还覆盖标题与说明）。',
          )}
        </p>
        <pre className="doc-code">
          <code>{`verdictHash = keccak256(utf8(canonicalJson({
  v: 2,
  subject,        // { kind: "circuit", processor, id } | { kind: "processor", address } | { kind: "netlist", netlistId }
  level,          // "clear" | "caution" | "danger"
  checkedAtBlock, // X Layer snapshot height (or live head)
  findings: findings.map(({ code, severity, title, detail, data }) => ({ code, severity, title, detail, data })),
})))`}</code>
        </pre>
      </DocSection>

      <DocSection id="s3" num="03" title={t('Finding code reference', '全部结果代码参考')}>
        <div className="doc-tbl-wrap">
          <table className="doc-tbl">
            <thead>
              <tr>
                <th>{t('Code', '代码')}</th>
                <th>{t('Severity', '级别')}</th>
                <th>{t('Area', '类别')}</th>
                <th>{t('Meaning', '含义')}</th>
              </tr>
            </thead>
            <tbody>
              {findings.map(([code, sev, area, desc]) => (
                <tr key={code}>
                  <td className="mono">{code}</td>
                  <td>
                    <span className="doc-pill" data-tone={sev === 'danger' ? 'danger' : sev.includes('caution') ? 'caution' : undefined}>
                      {sev}
                    </span>
                  </td>
                  <td>{area}</td>
                  <td>{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DocSection>
    </DocPage>
  )
}

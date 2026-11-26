import type { Metadata } from 'next'
import { DocPage, DocSection } from '@/components/DocPage'
import { i18n } from '@/lib/i18n'
import { BUILDER_CODE, REGISTRY_ADDRESS, XLAYER_EXPLORER } from '@/lib/registry-abi'
import { pageMeta } from '@/lib/share'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('On-chain badges', '链上徽章与合约'),
    t(
      'How ZhenRegistry verifies holder-bound seller badges on X Layer with EIP-712 and automatic transfer lapse.',
      'ZhenRegistry 如何在 X Layer 上通过 EIP-712 与实时持有者校验实现转手自动失效徽章。',
    ),
    '/docs/badges',
    lang,
  )
}

export default async function DocsBadgesPage() {
  const { t, l } = await i18n()
  const toc = [
    { id: 's1', label: t('Subject derivation', '对象标识计算') },
    { id: 's2', label: t('Holder-bound auto-lapse', '持有者绑定与转手失效') },
    { id: 's3', label: t('Reading badges in viem', '使用 viem 读取状态') },
    { id: 's4', label: t('Marketplace & listing embeds', '交易市场与挂单集成') },
  ]

  return (
    <DocPage
      current="/docs/badges"
      title={t('On-Chain Badges & ZhenRegistry', '链上徽章与合约读取')}
      lead={t(
        'Non-custodial EIP-712 attestations on X Layer mainnet that stay valid only while the recording wallet holds the circuit.',
        '部署在 X Layer 主网的非托管 EIP-712 链上徽章，仅在记录者钱包仍持有该电路时有效。',
      )}
      meta={[
        { label: t('Contract', '合约地址'), value: <a href={`${XLAYER_EXPLORER}/address/${REGISTRY_ADDRESS}`} rel="noopener noreferrer">0xba2B…9819</a> },
        { label: t('Chain ID', '链 ID'), value: '196 (X Layer)' },
        { label: t('Builder code', '归因代码'), value: BUILDER_CODE },
      ]}
      toc={toc}
    >
      <DocSection id="s1" num="01" title={t('Subject derivation', '对象标识计算')}>
        <p>
          {t(
            'ZhenRegistry identifies circuits and processors by deterministic 32-byte subject hashes so badges never collide across contracts:',
            'ZhenRegistry 使用确定性 32 字节哈希标识电路与处理器，确保不同合约之间不会冲突：',
          )}
        </p>
        <pre className="doc-code">
          <code>{`circuitSubject(processor, id) = keccak256(abi.encode(uint8(1), processor, uint256(id)))
processorSubject(processor)   = bytes32(uint256(uint160(processor)))`}</code>
        </pre>
      </DocSection>

      <DocSection id="s2" num="02" title={t('Holder-bound auto-lapse', '持有者绑定与转手失效')}>
        <ul>
          <li>
            <strong>{t('Mint-time check:', '上链时校验：')}</strong>{' '}
            {t(
              'For circuit badges, attest() executes a 50,000-gas staticcall to processor.ownerOf(id) and requires the caller (msg.sender) to be the current ERC-721 owner.',
              '记录电路徽章时，attest() 会以 50,000 gas 上限静态调用 processor.ownerOf(id)，要求调用者必须为当前持有者。',
            )}
          </li>
          <li>
            <strong>{t('Transfer auto-lapse:', '转手自动失效：')}</strong>{' '}
            {t(
              'isVerified(subject) re-checks ownerOf(id) against the stored recorder address on every read. The moment a circuit is transferred or sold, isVerified returns false with zero extra transactions.',
              '每次读取 isVerified(subject) 都会实时复核 ownerOf(id) 是否仍为原记录者；一旦电路转手或售出，徽章立即失效，无需额外撤销交易。',
            )}
          </li>
          <li>
            <strong>{t('ERC-8021 attribution:', 'ERC-8021 归因后缀：')}</strong>{' '}
            {t(
              `Web transactions append builder code ${BUILDER_CODE} to calldata for X Layer builder attribution.`,
              `网页发起的交易会在 calldata 末尾附加 ${BUILDER_CODE} 用于 X Layer 归因统计。`,
            )}
          </li>
        </ul>
      </DocSection>

      <DocSection id="s3" num="03" title={t('Reading badges in viem', '使用 viem 读取状态')}>
        <pre className="doc-code">
          <code>{`import { createPublicClient, http } from 'viem'

const client = createPublicClient({ transport: http('https://rpc.xlayer.tech') })
const registry = '0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819'

const subject = await client.readContract({
  address: registry,
  abi: registryAbi,
  functionName: 'circuitSubject',
  args: [processor, BigInt(id)],
})

const active = await client.readContract({
  address: registry,
  abi: registryAbi,
  functionName: 'isVerified',
  args: [subject],
})`}</code>
        </pre>
        <p>
          {t('For key isolation, admin controls and disclosure policy, see ', '关于密钥隔离、管理员约束与漏洞披露，请查看 ')}
          <a href={l('/security')}>{t('Security & contracts', '合约与风控')}</a>.
        </p>
      </DocSection>

      <DocSection id="s4" num="04" title={t('Marketplace & listing embeds', '交易市场与挂单集成')}>
        <p>
          {t(
            'Marketplaces and sellers can embed a live ZhenRegistry SVG shield by TapeOut name or processor/id, or link directly to the verdict and standalone DeWEB reader:',
            '交易市场与卖家可以通过 TapeOut 名称或处理器地址加编号嵌入实时 ZhenRegistry 徽章 SVG，或直接链接到检查页面与静态 DeWEB 读取器：',
          )}
        </p>
        <pre className="doc-code">
          <code>{`<!-- Live SVG shield by TapeOut name -->
<img src="https://usezhen.xyz/api/v1/badge/svg?name=1961.2.323" alt="Zhen badge" />

<!-- Live SVG shield by processor + id -->
<img src="https://usezhen.xyz/api/v1/badge/svg?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6&id=1961" alt="Zhen badge" />

<!-- Direct buyer check link -->
<a href="https://usezhen.xyz/check?q=1961.2.323">Check on Zhen</a>`}</code>
        </pre>
        <p>
          {t('Browse recorded badges on ', '查看所有链上已记录徽章：')}
          <a href={l('/badges')}>/badges</a>
          {' · '}
          <a href="/deweb/index.html">{t('Standalone DeWEB reader', '静态 DeWEB 读取器')}</a>
        </p>
      </DocSection>
    </DocPage>
  )
}

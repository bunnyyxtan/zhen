import type { Metadata } from 'next'
import { DocSection, LegalStandalonePage } from '@/components/DocPage'
import { repoPublic } from '@/lib/hosts'
import { i18n } from '@/lib/i18n'
import { BUILDER_CODE, REGISTRY_ADDRESS, XLAYER_EXPLORER } from '@/lib/registry-abi'
import { pageMeta } from '@/lib/share'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Legal & open-source notices', '法律声明与开源许可'),
    t(
      'Independent project status, MIT open-source license, third-party attributions and X Layer registry deployment.',
      '独立项目声明、MIT 开源许可、第三方软件与字体归属说明以及 X Layer 合约部署信息。',
    ),
    '/legal',
    lang,
  )
}

export default async function LegalPage() {
  const { t, l } = await i18n()

  const deps: readonly [string, string, string][] = [
    ['Zhen (@zhen/core, @zhen/indexer, @zhen/web)', 'MIT', t('Protocol verification engine, indexer and web app', '协议验证引擎、索引器与网页应用')],
    ['Next.js & React', 'MIT', t('Server-rendered routing and UI runtime', '服务端渲染路由与前端运行时')],
    ['viem', 'MIT', t('X Layer RPC client and ABI encoding', 'X Layer RPC 客户端与 ABI 编码')],
    ['OpenZeppelin Contracts v5', 'MIT', t('Ownable2Step and ECDSA / EIP-712 primitives', '两步权限管理与 EIP-712 签名基础库')],
    ['@noble/hashes', 'MIT', t('Keccak-256 netlist and fingerprint hashing', 'Keccak-256 网表与指纹哈希计算')],
    ['taste-skill design kit', 'MIT', t('Base editorial layout and typography tokens', '基础排版与设计系统规范')],
    ['Funnel Display, Funnel Sans, DM Mono', 'SIL OFL 1.1', t('Open-source typefaces served via Google Fonts', '通过 Google Fonts 加载的开源字体')],
  ]

  return (
    <LegalStandalonePage
      eyebrow={t('Legal', '法律声明')}
      title={t('Legal & Open-Source Notices', '法律声明与开源许可')}
      lead={t(
        'Project independence, MIT licensing, third-party software attributions and public X Layer deployment identifiers.',
        '项目独立性声明、MIT 开源协议、第三方组件许可说明以及 X Layer 公开部署标识。',
      )}
      meta={[
        { label: t('License', '开源许可'), value: 'MIT' },
        { label: t('Registry', '链上合约'), value: <a href={`${XLAYER_EXPLORER}/address/${REGISTRY_ADDRESS}`} rel="noopener noreferrer">0xba2B…9819</a> },
        { label: t('Builder code', '归因代码'), value: BUILDER_CODE },
      ]}
    >
      <DocSection id="s1" num="01" title={t('Independence & non-affiliation', '独立性声明')}>
        <p>
          {t(
            'Zhen is an independent open-source tool built for X Layer TapeOut Accelerate. It is not affiliated with, sponsored by, endorsed by, or operated by OKX, X Layer, TapeOut or FabX.',
            'Zhen 是为 X Layer TapeOut Accelerate 构建的独立开源工具，与 OKX、X Layer、TapeOut 及 FabX 无隶属、赞助、背书或联合运营关系。',
          )}
        </p>
        <p>
          {t(
            'References to TapeOut, FabX, FAB-Genisis, X Layer and OKX Connect identify public on-chain contracts, APIs and wallet standards read or supported by Zhen.',
            '页面中提及的 TapeOut、FabX、FAB-Genisis、X Layer 与 OKX Connect 仅用于标识 Zhen 所读取或兼容的公开链上合约、接口与钱包标准。',
          )}
        </p>
      </DocSection>

      <DocSection id="s2" num="02" title={t('MIT open-source license', 'MIT 开源协议')}>
        <p>
          {t(
            'Zhen’s smart contracts, indexer, @zhen/core bit-sliced simulator and web application are released under the MIT License. Anyone can audit the source code, recompute verdicts from X Layer state, or run their own verifier.',
            'Zhen 的智能合约、索引器、@zhen/core 并行模拟器与网页应用均采用 MIT 协议开源。任何人均可在本地审计源码、复算 X Layer 状态结论或独立运行验证节点。',
          )}{' '}
          {repoPublic() ? (
            <a href="https://github.com/bunnyyxtan/zhen" rel="noopener noreferrer">
              github.com/bunnyyxtan/zhen
            </a>
          ) : (
            t('The source repository is private for now; the license applies to the code once it is published.', '源码仓库目前为私有；代码公开后适用该许可证。')
          )}
        </p>
      </DocSection>

      <DocSection id="s3" num="03" title={t('Third-party software & fonts', '第三方软件与字体许可')}>
        <div className="doc-tbl-wrap">
          <table className="doc-tbl">
            <thead>
              <tr>
                <th>{t('Package / Asset', '组件 / 资源')}</th>
                <th>{t('License', '协议')}</th>
                <th>{t('Role', '用途')}</th>
              </tr>
            </thead>
            <tbody>
              {deps.map(([pkg, lic, role]) => (
                <tr key={pkg}>
                  <td><strong>{pkg}</strong></td>
                  <td className="mono">{lic}</td>
                  <td>{role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          {t('Related: ', '相关页面：')}
          <a href={l('/terms')}>{t('Terms of use', '使用条款')}</a>
          {' · '}
          <a href={l('/privacy')}>{t('Privacy policy', '隐私说明')}</a>
        </p>
      </DocSection>
    </LegalStandalonePage>
  )
}

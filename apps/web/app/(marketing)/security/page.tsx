import type { Metadata } from 'next'
import { DocSection, ProtocolStandalonePage } from '@/components/DocPage'
import { anchorRoles } from '@/lib/anchor-chain'
import { repoPublic, X_HANDLE, X_URL } from '@/lib/hosts'
import { i18n } from '@/lib/i18n'
import { XLAYER_EXPLORER } from '@/lib/registry-abi'
import { pageMeta } from '@/lib/share'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Security & contracts', '合约与风控'),
    t(
      'X Layer contract addresses, EIP-712 badge guards, gas limits, known tradeoffs and private vulnerability reporting.',
      'X Layer 合约地址、EIP-712 徽章约束、Gas 上限、已知边界以及漏洞私密披露流程。',
    ),
    '/security',
    lang,
  )
}

export default async function SecurityPage() {
  const { t } = await i18n()

  const contracts: readonly [string, string, string, string][] = [
    ['ZhenRegistry', '0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819', t('Badge registry', '徽章注册合约'), t('Verifies EIP-712 signatures, checks live ownerOf, stores seller badges.', '验证 EIP-712 签名、实时核对 ownerOf 并记录卖家徽章。')],
    ['Registry Owner', '0x0b81DB635aC8ef39C470fB7431655A8d79BdB82c', t('Ownable2Step', '两步管理员'), t('Can revoke badges, rotate signer, adjust fee and withdraw fees. Renounce disabled.', '可撤销徽章、轮换签名地址、设置费用与提款，已禁用放弃权限。')],
    ['API Signer', '0xf293520D4427E6E937E8b1C206b8ACBe26a3f045', t('Hot signing key', '只读签名密钥'), t('Signs non-danger verdicts only; zero admin or withdrawal rights.', '仅用于签名非高危检查结果，无合约管理或资金提取权限。')],
    ['TapeOut Factory', '0x1f09daefa827f02cbb40967cc91b259763760761', t('Read-only source', '只读数据源'), t('Enumerates every TapeOut processor deployed on X Layer.', '枚举 X Layer 上所有通过工厂部署的 TapeOut 处理器。')],
    ['FAB-Genisis', '0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6', t('Read-only source', '只读数据源'), t('FabX Proof-of-Design processor contract read by the indexer.', '索引器读取的 FabX PoD 处理器合约。')],
  ]

  // Read from the contract, not typed, so the page stays right after an owner change.
  const roles = await anchorRoles()
  const anchorRows: readonly [string, string, string, string][] = roles
    ? [
        ['ZhenAnchor', roles.address, t('Merkle root anchor', '默克尔根锚定合约'), t('Stores the Merkle root of each index snapshot. Write-once, blocks only increase.', '记录每次索引快照的默克尔根。一经写入不可更改，区块号只增不减。')],
        ['Anchor Owner', roles.owner, t('Ownable2Step', '两步管理员'), t('Can replace the anchorer. Cannot change or remove a root already posted. Renounce disabled.', '可更换锚定地址。无法修改或删除已写入的根。已禁用放弃所有权。')],
        ['Anchorer', roles.anchorer, t('Hot wallet with a little OKB', '仅存少量 OKB 的热钱包'), t('Posts the root of a newer snapshot after each refresh. Cannot overwrite a root or move funds of the contracts. Today one person on the team holds this key; the owner can hand it to an automated key or a multisig with setAnchorer.', '每次刷新后写入更新快照的根。无法覆盖已有的根，也无法动用合约资金。目前由团队中的一人持有该密钥；管理员可通过 setAnchorer 把它交给自动化密钥或多签。')],
      ]
    : []
  const rows = [...contracts, ...anchorRows]

  return (
    <ProtocolStandalonePage
      eyebrow={t('Contract & risk model', '合约与风控模型')}
      title={t('Security & Contracts', '合约与风控')}
      lead={t(
        'How ZhenRegistry isolates admin and signing keys on X Layer, enforces holder-bound badges, and handles responsible disclosure.',
        'ZhenRegistry 如何在 X Layer 上隔离管理密钥与签名密钥、强制执行持有者绑定徽章以及处理负责任漏洞披露。',
      )}
      meta={[
        { label: t('Registry', '注册合约'), value: <a href={`${XLAYER_EXPLORER}/address/0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819`} rel="noopener noreferrer">0xba2B…9819</a> },
        { label: t('Source (Sourcify 196)', '源码校验 (Sourcify 196)'), value: <a href="https://repo.sourcify.dev/196/0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819" rel="noopener noreferrer">exact_match</a> },
        ...(repoPublic() ? [{ label: 'GitHub', value: <a href="https://github.com/bunnyyxtan/zhen" rel="noopener noreferrer">bunnyyxtan/zhen</a> }] : []),
        { label: 'X', value: <a href={X_URL} rel="noopener noreferrer">{X_HANDLE}</a> },
        { label: t('Holder gas cap', '持有者查询上限'), value: '50,000 gas' },
        { label: t('Ack SLA', '响应时限'), value: '72h / 7d' },
      ]}
    >
      <section className="sp-panel">
        <DocSection id="s1" num="01" title={t('Contracts & key isolation', '合约地址与密钥隔离')}>
          <p>
            {t(
              'Administrative control and verdict signing are strictly separated across distinct keys on X Layer mainnet (chain 196).',
              '合约管理权与结果签名权在 X Layer 主网（链 196）上严格分离。',
            )}
          </p>
          <div className="doc-tbl-wrap">
            <table className="doc-tbl">
              <thead>
                <tr>
                  <th>{t('Component', '组件')}</th>
                  <th>{t('Address', '地址')}</th>
                  <th>{t('Role', '权限')}</th>
                  <th>{t('Scope', '职责范围')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, addr, role, scope]) => (
                  <tr key={name}>
                    <td><strong>{name}</strong></td>
                    <td className="mono">
                      <a href={`${XLAYER_EXPLORER}/address/${addr}`} rel="noopener noreferrer">
                        {addr.slice(0, 8)}…{addr.slice(-6)}
                      </a>
                    </td>
                    <td>{role}</td>
                    <td>{scope}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DocSection>
      </section>

      <section className="sp-panel">
        <DocSection id="s2" num="02" title={t('On-chain guards', '链上防护机制')}>
          <div className="sp-cards">
            <div className="sp-card">
              <h3>{t('EIP-712 seller & domain binding', 'EIP-712 卖家与域绑定')}</h3>
              <p>
                {t(
                  'Every signature binds to chainId 196, ZhenRegistry address, msg.sender, subject, verdictHash, checkedAtBlock, a 256-bit nonce and a 15-minute deadline.',
                  '每次签名均绑定至链 196、合约地址、msg.sender、对象标识、结果哈希、检查区块、256 位随机 nonce 及 15 分钟有效期。',
                )}
              </p>
            </div>
            <div className="sp-card">
              <h3>{t('Danger verdicts rejected on-chain', '链上拒绝高危结果')}</h3>
              <p>
                {t(
                  'attest reverts with DangerNotBadged if level >= 2, and POST /api/v1/badge/sign refuses any verdict containing hidden findings.',
                  '当级别 >= 2 时，attest 会以 DangerNotBadged 回滚；签名接口同时拒绝包含未公开检出项的结果。',
                )}
              </p>
            </div>
            <div className="sp-card">
              <h3>{t('50,000-gas holder auto-lapse', '50,000 Gas 实时核验与转手失效')}</h3>
              <p>
                {t(
                  'attest and isVerified call processor.ownerOf(id) via assembly staticcall capped at 50,000 gas and 32 return bytes, dropping badges immediately upon transfer.',
                  '通过限制 50,000 gas 与 32 字节返回值的 staticcall 读取 ownerOf(id)，电路转手后徽章立即失效。',
                )}
              </p>
            </div>
            <div className="sp-card">
              <h3>{t('Monotonicity & permanent revocation', '区块单调性与永久撤销')}</h3>
              <p>
                {t(
                  'A seller can overwrite their badge only with a strictly newer checkedAtBlock. Revoked subjects revert with SubjectRevoked forever.',
                  '同一卖家仅可用更新区块覆盖旧徽章；已撤销的徽章永久无法再次记录。',
                )}
              </p>
            </div>
          </div>
        </DocSection>
      </section>

      <section className="sp-panel">
        <DocSection id="s3" num="03" title={t('Known boundaries & disclosure', '已知边界与漏洞披露')}>
          <ul>
            <li>
              <strong>{t('Processor deployer lookup:', '处理器徽章依赖索引部署者：')}</strong>{' '}
              {t(
                'TapeOut processors do not expose an on-chain deployer getter, so processor badges verify against the indexed creation transaction sender.',
                'TapeOut 处理器合约本身不提供部署者读取接口，因此处理器徽章依赖索引的创建交易发送者。',
              )}
            </li>
            <li>
              <strong>{t('Buy-back badge reactivation:', '回购后旧徽章恢复：')}</strong>{' '}
              {t(
                'If a circuit is transferred away and later bought back by the earlier badge recorder, isVerified turns true again under the older checkedAtBlock. Always inspect checkedAtBlock alongside active status.',
                '若电路转出后又被原徽章记录者买回，旧徽章会按其记录时的 checkedAtBlock 重新生效，请同时查看检查区块。',
              )}
            </li>
            <li>
              <strong>{t('Private reporting:', '私密漏洞披露：')}</strong>{' '}
              {repoPublic() ? (
                <>
                  {t('Report issues via ', '请通过 GitHub 仓库的 ')}
                  <a href="https://github.com/bunnyyxtan/zhen/security/advisories/new" rel="noopener noreferrer">
                    {t('GitHub private security advisories', '私密漏洞报告通道')}
                  </a>
                  {t(
                    '. Expect acknowledgement within 72 hours and a status update within 7 days.',
                    ' 提交报告，请勿公开提交 Issue 或 PR。我们会在 72 小时内确认收到，并在 7 天内反馈进展。',
                  )}
                </>
              ) : (
                <>
                  {t('While the source repository is private, report issues by direct message to ', '源码仓库公开前，请通过 X 私信联系 ')}
                  <a href={X_URL} rel="noopener noreferrer">
                    {X_HANDLE}
                  </a>
                  {t(
                    ' on X, and do not post them publicly. Expect acknowledgement within 72 hours and a status update within 7 days.',
                    ' 报告问题，请勿公开发布。我们会在 72 小时内确认收到，并在 7 天内反馈进展。',
                  )}
                </>
              )}
            </li>
          </ul>
          <div className="doc-tbl-wrap">
            <table className="doc-tbl">
              <thead>
                <tr>
                  <th>{t('In scope', '在范围内')}</th>
                  <th>{t('Out of scope', '不在范围内')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{t('ZhenRegistry signature checks, fee accounting, holder checks, revocation', 'ZhenRegistry 签名校验、费用、持有者核验与撤销')}</td>
                  <td>{t('Upstream TapeOut or FabX contracts (report to their owners)', '上游 TapeOut 或 FabX 合约（请向其团队报告）')}</td>
                </tr>
                <tr>
                  <td>{t('Signing API key handling, injection, SSRF or wrong-verdict indexer bugs', '签名接口密钥处理、注入或导致错误结论的索引漏洞')}</td>
                  <td>{t('Compromised user wallets/browsers or public read API rate limits', '用户本地钱包被控或公共只读接口限流')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </DocSection>
      </section>
    </ProtocolStandalonePage>
  )
}

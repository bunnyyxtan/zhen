import type { Metadata } from 'next'
import { DocSection, LegalStandalonePage } from '@/components/DocPage'
import { i18n } from '@/lib/i18n'
import { pageMeta } from '@/lib/share'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Terms of use', '使用条款'),
    t(
      'Terms governing Zhen verdicts, non-custodial X Layer badge transactions, revocation rights and disclaimer of warranties.',
      'Zhen 检查结果说明、非托管 X Layer 徽章交易、撤销权限以及免责条款。',
    ),
    '/terms',
    lang,
  )
}

export default async function TermsPage() {
  const { t, l } = await i18n()

  return (
    <LegalStandalonePage
      eyebrow={t('Terms', '条款')}
      title={t('Terms of Use', '使用条款')}
      lead={t(
        'Clear rules for using Zhen’s web app, HTTP API and X Layer badge registry. Effective November 2026.',
        '使用 Zhen 网页应用、HTTP 接口及 X Layer 徽章合约的条款说明。2026 年 11 月生效。',
      )}
      meta={[
        { label: t('Effective', '生效日期'), value: '2026-11-18' },
        { label: t('Service', '服务地址'), value: 'https://usezhen.xyz' },
        { label: t('Governing chain', '链上网络'), value: 'X Layer (196)' },
      ]}
    >
      <DocSection id="s1" num="01" title={t('Informational use only', '仅供参考说明')}>
        <p>
          {t(
            'Zhen reports factual checks computed from public X Layer contracts and public FabX PoD data as of the displayed checkedAtBlock. Nothing on Zhen is financial, investment, tax or legal advice.',
            'Zhen 展示的是截至所标注 checkedAtBlock 的 X Layer 公开合约与 FabX PoD 公开数据的客观比对结果。本站内容不构成任何投资、财务或法律建议。',
          )}
        </p>
        <p>
          {t(
            'A verdict of "No issues found in these checks" means only that Zhen’s automated checks did not detect a copy, look-alike or failing PoD vector in public X Layer data. It carries no warranty of market value, fitness for a particular purpose, or absence of sealed FabX commitments.',
            '“这些检查没有发现问题”仅表示在 X Layer 公开数据中未检出重复网表、同名差异部署或失败的 PoD 测试向量，不对资产价值、特定用途适用性或是否存在未公开的 FabX 密封提交作任何承诺。',
          )}
        </p>
      </DocSection>

      <DocSection id="s2" num="02" title={t('Non-custodial badges & fees', '非托管徽章与费用')}>
        <p>
          {t(
            'Recording a seller badge is a self-custody transaction sent directly from your wallet to ZhenRegistry on X Layer. Zhen never takes custody of your circuits, tokens or private keys.',
            '记录徽章是由你通过自托管钱包直接向 X Layer 上的 ZhenRegistry 发起的交易。Zhen 从不托管你的电路资产、代币或私钥。',
          )}
        </p>
        <p>
          {t(
            'Blockchain transactions are irreversible. Network gas and any registry fee paid upon attest() cannot be refunded by Zhen, and badges automatically stop counting under isVerified() once a circuit is transferred.',
            '链上交易不可逆转。调用 attest() 所支付的网络 gas 与注册费用无法退还；当电路发生转移时，isVerified() 会自动返回失效状态。',
          )}
        </p>
      </DocSection>

      <DocSection id="s3" num="03" title={t('Revocation & API fair use', '徽章撤销与合理使用')}>
        <ul>
          <li>
            <strong>{t('Badge revocation:', '徽章撤销：')}</strong>{' '}
            {t(
              'The ZhenRegistry owner reserves the right to revoke a badge via revoke() if it was issued under a software bug, stale index defect, or invalidated verdict. Revoked subjects cannot be re-attested.',
              '如因索引缺陷或签名错误导致徽章失实，ZhenRegistry 管理员保留通过 revoke() 撤销该徽章的权利；被撤销的对象无法再次上链。',
            )}
          </li>
          <li>
            <strong>{t('Public API fair use:', '公共接口合理使用：')}</strong>{' '}
            {t(
              'Automated clients may query /api/v1/check and /api/v1/badge/svg within reasonable traffic limits. Attempts to abuse /api/v1/badge/sign or bypass rate limits may be blocked.',
              '自动化客户端可在合理频率内查询 /api/v1/check 与 /api/v1/badge/svg；恶意刷取或绕过 /api/v1/badge/sign 限流的行为将被拦截。',
            )}
          </li>
        </ul>
      </DocSection>

      <DocSection id="s4" num="04" title={t('Limitation of liability', '责任限制')}>
        <p>
          {t(
            'Zhen is provided "as is" and "as available" without warranties of any kind. To the maximum extent permitted by law, Zhen contributors are not liable for any indirect, incidental or consequential damages arising from reliance on indexed data, RPC availability or on-chain transactions. See also ',
            'Zhen 按“现状”与“可用”基础提供，不附带任何明示或默示的责任承诺。在法律允许的最大范围内，Zhen 贡献者不对因依赖索引数据、RPC 可用性或链上交易造成的任何间接损失承担责任。另请参阅 ',
          )}
          <a href={l('/privacy')}>{t('Privacy Policy', '隐私说明')}</a>
          {' · '}
          <a href={l('/legal')}>{t('Legal & Open-Source Notices', '法律与开源声明')}</a>.
        </p>
      </DocSection>
    </LegalStandalonePage>
  )
}

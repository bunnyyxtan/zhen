import type { Metadata } from 'next'
import { DocSection, LegalStandalonePage } from '@/components/DocPage'
import { i18n } from '@/lib/i18n'
import { pageMeta } from '@/lib/share'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Privacy policy', '隐私说明'),
    t(
      'Zero accounts or cookies, client-side netlist hashing in @zhen/core, and minimal operational telemetry on usezhen.xyz.',
      '零账号零 Cookie、浏览器本地哈希计算以及 usezhen.xyz 极简运行日志说明。',
    ),
    '/privacy',
    lang,
  )
}

export default async function PrivacyPage() {
  const { t, l } = await i18n()

  return (
    <LegalStandalonePage
      eyebrow={t('Privacy', '隐私')}
      title={t('Privacy Policy', '隐私说明')}
      lead={t(
        'Zhen is built to verify public circuits without collecting personal profiles, tracking cookies or raw private designs.',
        'Zhen 在不收集个人资料、不设置跟踪 Cookie、不上传未流片原始字节的前提下完成链上比对。',
      )}
      meta={[
        { label: t('Effective', '生效日期'), value: '2026-11-18' },
        { label: t('Accounts / Cookies', '账号 / Cookie'), value: t('None', '无') },
        { label: t('Raw netlists', '原始网表'), value: t('Browser-only', '仅留存浏览器本地') },
      ]}
    >
      <DocSection id="s1" num="01" title={t('Zero accounts or cookies', '无账号与无 Cookie')}>
        <p>
          {t(
            'Zhen does not require registration, email addresses or wallet connection to inspect circuits, processors, PoD tasks or netlists. We do not set tracking cookies, run ad pixels or use third-party analytics.',
            '浏览和检查电路、处理器、PoD 任务或网表无需注册账号、填写邮箱或连接钱包。本站不设置跟踪 Cookie，不使用广告像素或第三方分析脚本。',
          )}
        </p>
      </DocSection>

      <DocSection id="s2" num="02" title={t('Local-first design checks', '本地优先的设计检查')}>
        <p className="doc-note">
          {t(
            'When you drop a tapeout-circuit.json file or paste raw TAP-02 hex on /check, @zhen/core compiles, hashes and fingerprints the circuit locally inside your browser.',
            '当你在 /check 页面拖入 tapeout-circuit.json 文件或粘贴原始 TAP-02 十六进制时，@zhen/core 会在你的浏览器本地完成编译、哈希与行为指纹计算。',
          )}
        </p>
        <p>
          {t(
            'Your raw netlist bytes and canvas files are never uploaded to Zhen servers. Only the derived keccak256 netlistId, optional behaviour fingerprint hash and optional PoD cost integer are sent to render the verdict.',
            '原始网表字节与画布文件不会上传至 Zhen 服务器，仅发送派生出的 keccak256 netlistId、可选行为指纹哈希和可选 PoD 成本数值用于比对。',
          )}
        </p>
      </DocSection>

      <DocSection id="s3" num="03" title={t('Public blockchain data', '公开链上数据')}>
        <p>
          {t(
            'Everything Zhen indexes (processor addresses, deployers, taped-out circuit bytes, holders and ZhenRegistry Attested events) comes from public X Layer blockchain state and FabX’s public API. Transactions you send to ZhenRegistry are permanently public on X Layer.',
            'Zhen 索引的所有数据（处理器地址、部署者、已流片电路字节、持有者以及 ZhenRegistry 的 Attested 事件）均来自 X Layer 公开链上状态与 FabX 公开接口。你向 ZhenRegistry 发送的交易将永久公开记录在 X Layer 上。',
          )}
        </p>
      </DocSection>

      <DocSection id="s4" num="04" title={t('Operational logs & RPCs', '运行日志与外部 RPC')}>
        <ul>
          <li>
            <strong>{t('Signing rate limit:', '签名限流：')}</strong>{' '}
            {t(
              'POST /api/v1/badge/sign temporarily keeps recent request timestamps per client IP (x-forwarded-for) in volatile server memory to enforce the 10 req/min limit.',
              'POST /api/v1/badge/sign 会在服务端易失性内存中短暂保留近期请求时间戳，用于执行每分钟 10 次的限流保护。',
            )}
          </li>
          <li>
            <strong>{t('Hosting & font delivery:', '托管与字体加载：')}</strong>{' '}
            {t(
              'Standard HTTP request logs are handled by Vercel hosting, and typography files load from Google Fonts.',
              '基础 HTTP 访问日志由 Vercel 托管平台处理，网页字体由 Google Fonts 提供。',
            )}
          </li>
          <li>
            <strong>{t('Wallet & RPC connections:', '钱包与链上 RPC 连接：')}</strong>{' '}
            {t(
              'When you click Record a badge, your browser connects directly to your chosen wallet (including OKX Connect when selected) and X Layer public RPCs.',
              '当你点击记录徽章时，浏览器会直接与你选择的钱包（含 OKX Connect）及 X Layer 公共 RPC 通信。',
            )}
          </li>
        </ul>
        <p>
          {t('Related: ', '相关页面：')}
          <a href={l('/terms')}>{t('Terms of use', '使用条款')}</a>
          {' · '}
          <a href={l('/legal')}>{t('Legal & licenses', '法律与开源')}</a>
        </p>
      </DocSection>
    </LegalStandalonePage>
  )
}

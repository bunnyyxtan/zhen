import type { Metadata } from 'next'
import { DocSection, LegalStandalonePage } from '@/components/DocPage'
import { i18n } from '@/lib/i18n'
import { pageMeta } from '@/lib/share'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Privacy policy', '隐私说明'),
    t(
      'Zero accounts or cookies for checks, client-side netlist hashing in @zhen/core, and what Telegram and webhook alerts store in Upstash Redis.',
      '检查无需账号或 Cookie、浏览器本地哈希计算，以及 Telegram 与 Webhook 提醒在 Upstash Redis 中保存的字段说明。',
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
        { label: t('Effective', '生效日期'), value: '2026-11-27' },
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
            'Everything Zhen indexes (processor addresses, deployers, taped-out circuit bytes, holders, ZhenRegistry Attested events and ZhenAnchor roots) comes from public X Layer blockchain state and FabX’s public API. Transactions you send to ZhenRegistry are permanently public on X Layer.',
            'Zhen 索引的所有数据（处理器地址、部署者、已流片电路字节、持有者、ZhenRegistry 的 Attested 事件与 ZhenAnchor 根）均来自 X Layer 公开链上状态与 FabX 公开接口。你向 ZhenRegistry 发送的交易将永久公开记录在 X Layer 上。',
          )}
        </p>
      </DocSection>

      <DocSection id="s4" num="04" title={t('Watchlists, Telegram bot & webhook alerts', '关注列表、Telegram 机器人与 Webhook 提醒')}>
        <p>
          {t(
            'On the web, items you add on /watch are kept in your own browser storage (localStorage). If you opt into push alerts via the Telegram bot or register a signed webhook, those subscription records are stored in Upstash Redis:',
            '网页端在 /watch 添加的关注项保存在你自己的浏览器本地存储（localStorage）中。如果你启用 Telegram 机器人提醒或注册签名 Webhook，相关订阅记录保存在 Upstash Redis 中：',
          )}
        </p>
        <ul>
          <li>
            <strong>{t('Telegram bot subscriptions:', 'Telegram 机器人订阅：')}</strong>{' '}
            {t(
              'Stores your Telegram chat ID, Telegram username (when present on incoming messages), chosen language (en or zh), watched targets (target identifier, label, kind and timestamp added), quiet-hours window (UTC start and end hours, if enabled), delivery mode (instant or daily summary, last summary date and any alerts queued during quiet hours or for the daily summary), short-lived /start link codes, and alert deduplication keys so the same event is not sent twice.',
              '保存你的 Telegram chat ID、消息附带的 Telegram 用户名（如有）、所选语言（en 或 zh）、关注对象列表（目标标识、名称、类型与添加时间）、免打扰时段（开启时的 UTC 起止小时）、发送模式（即时或每日摘要、上次摘要日期及免打扰或摘要待发队列）、短期有效的 /start 绑定码，以及防止重复推送的去重键。',
            )}
          </li>
          <li>
            <strong>{t('Signed webhook subscriptions:', '签名 Webhook 订阅：')}</strong>{' '}
            {t(
              'Stores the owner wallet address, webhook destination URL, watched targets, optional label, SHA-256 hash of the management token (never the raw token), creation timestamp, active flag, recent delivery status entries (up to 50), and pending retry items.',
              '保存所有者钱包地址、Webhook 接收 URL、关注对象列表、可选备注名、管理令牌的 SHA-256 哈希（不保存明文令牌）、创建时间、启用标记、最近 50 条投递状态记录及待重试队列项。',
            )}
          </li>
          <li>
            <strong>{t('How to stop alerts:', '如何停止提醒：')}</strong>{' '}
            {t(
              'In Telegram, send /unwatch <target> to stop watching one item, or /clear to clear every watch in that chat and stop alert deliveries. For webhooks, call DELETE /api/v1/webhooks?id=wh_... with Authorization: Bearer <manageToken>. On /watch in the browser, click Remove next to any item.',
              '在 Telegram 中发送 /unwatch <目标> 可取消单个关注，发送 /clear 可清空当前聊天的全部关注并停止提醒推送。对于 Webhook，携带 Authorization: Bearer <manageToken> 调用 DELETE /api/v1/webhooks?id=wh_... 即可停用删除。浏览器端在 /watch 点击对应条目旁的“移除”即可。',
            )}
          </li>
        </ul>
      </DocSection>

      <DocSection id="s5" num="05" title={t('Operational logs & RPCs', '运行日志与外部 RPC')}>
        <ul>
          <li>
            <strong>{t('Rate limits:', '请求限流：')}</strong>{' '}
            {t(
              'POST /api/v1/badge/sign keeps short-lived request timestamps per client IP in volatile server memory, and Telegram/webhook endpoints keep short-lived hashed counters in Upstash Redis to enforce per-minute command and registration limits.',
              'POST /api/v1/badge/sign 在服务端易失性内存中短暂保留客户端 IP 时间戳，Telegram 与 Webhook 接口在 Upstash Redis 中保存短期哈希计数，用于执行每分钟频率限制。',
            )}
          </li>
          <li>
            <strong>{t('Hosting & font delivery:', '托管与字体加载：')}</strong>{' '}
            {t(
              'Standard HTTP request logs are handled by Cloudflare, which hosts the site, and typography files load from Google Fonts.',
              '基础 HTTP 访问日志由托管平台 Cloudflare 处理，网页字体由 Google Fonts 提供。',
            )}
          </li>
          <li>
            <strong>{t('Wallet & RPC connections:', '钱包与链上 RPC 连接：')}</strong>{' '}
            {t(
              'When a verdict page opens, your browser reads its anchored root from an X Layer public RPC to check it. When you click Record a badge, your browser connects directly to your chosen wallet and X Layer public RPCs.',
              '打开检查结果页时，浏览器会从 X Layer 公共 RPC 读取锚定根来核对结果。当你点击记录徽章时，浏览器会直接与你选择的钱包及 X Layer 公共 RPC 通信。',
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

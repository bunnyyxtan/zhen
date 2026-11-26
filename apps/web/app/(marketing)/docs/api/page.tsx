import type { Metadata } from 'next'
import { DocPage, DocSection } from '@/components/DocPage'
import { i18n } from '@/lib/i18n'
import { pageMeta } from '@/lib/share'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('HTTP API reference', 'HTTP 接口文档'),
    t(
      'Public read endpoints for TapeOut circuit checks, SVG status shields and EIP-712 badge signing on X Layer.',
      'TapeOut 电路检查公开读取接口、实时 SVG 徽章接口与 EIP-712 签名接口文档。',
    ),
    '/docs/api',
    lang,
  )
}

export default async function DocsApiPage() {
  const { t, l } = await i18n()
  const toc = [
    { id: 's1', label: t('GET /api/v1/check', 'GET /api/v1/check 查询接口') },
    { id: 's2', label: t('GET /api/v1/badge/svg', 'GET /api/v1/badge/svg 徽章图') },
    { id: 's3', label: t('POST /api/v1/badge/sign', 'POST /api/v1/badge/sign 签名') },
  ]

  return (
    <DocPage
      current="/docs/api"
      title={t('HTTP API Reference', 'HTTP 接口文档')}
      lead={t(
        'Zero-key public read endpoints backed by the X Layer SQLite snapshot, plus live badge SVG shields and EIP-712 seller signing.',
        '无需密钥的公开只读接口，基于 X Layer 快照返回 JSON 结果，并提供实时徽章 SVG 与卖家签名接口。',
      )}
      meta={[
        { label: t('Base URL', '基础地址'), value: 'https://usezhen.xyz/api/v1' },
        { label: t('Auth', '鉴权'), value: t('None for reads', '只读接口免密钥') },
        { label: t('Sign limit', '签名限流'), value: '10 req/min / IP' },
      ]}
      toc={toc}
    >
      <DocSection id="s1" num="01" title="GET /api/v1/check">
        <p>
          {t(
            'Returns a public verdict JSON object with checkedAtBlock, verdictHash, level, and public findings. Supports four lookup modes:',
            '返回包含 checkedAtBlock、verdictHash、level 与公开 findings 的 JSON 对象，支持四种查询模式：',
          )}
        </p>
        <pre className="doc-code">
          <code>{`# 1. By TapeOut dot-name (circuit, processor.circuit, or task.processor.circuit)
curl "https://usezhen.xyz/api/v1/check?name=1961.2.323"

# 2. By processor address + circuit ID
curl "https://usezhen.xyz/api/v1/check?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6&id=1961"

# 3. By processor address alone
curl "https://usezhen.xyz/api/v1/check?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6"

# 4. By untaped netlist hash (plus optional behaviour fingerprint & PoD cost)
curl "https://usezhen.xyz/api/v1/check?netlistId=<32-byte-hash>&fpHash=<hash>&cost=351"`}</code>
        </pre>
        <p>
          {t(
            'For untaped designs, compute netlistId and fpHash locally on ',
            '对于未流片的设计，建议先在 ',
          )}
          <a href={l('/check')}>/check</a>
          {t(' so raw netlist bytes never leave the browser.', ' 本地计算哈希与指纹，避免上传原始字节。')}
        </p>
      </DocSection>

      <DocSection id="s2" num="02" title="GET /api/v1/badge/svg">
        <p>
          {t(
            'Reads ZhenRegistry.isVerified live from X Layer and returns a cache-friendly image/svg+xml shield for marketplaces, docs, and README embeds.',
            '从 X Layer 实时读取 ZhenRegistry.isVerified 状态，返回适用于交易市场、文档与 README 嵌入的 image/svg+xml 徽章。',
          )}
        </p>
        <pre className="doc-code">
          <code>{`curl "https://usezhen.xyz/api/v1/badge/svg?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6&id=1961"

# Markdown embed
[![Zhen status](https://usezhen.xyz/api/v1/badge/svg?processor=0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6&id=1961)](https://usezhen.xyz/c/0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6/1961)`}</code>
        </pre>
      </DocSection>

      <DocSection id="s3" num="03" title="POST /api/v1/badge/sign">
        <p>
          {t(
            'Issues a short-lived (15-minute) EIP-712 signature bound to the caller wallet address (seller), subject, verdictHash, checkedAtBlock, and a 256-bit nonce. Refuses danger verdicts (level >= 2) and verdicts with hidden findings.',
            '签发有效期 15 分钟的 EIP-712 签名，绑定调用者钱包地址（seller）、subject、verdictHash、checkedAtBlock 与 256 位随机数。高危结果（level >= 2）将被拒绝签发。',
          )}
        </p>
        <pre className="doc-code">
          <code>{`curl -X POST "https://usezhen.xyz/api/v1/badge/sign" \\
  -H "content-type: application/json" \\
  -d '{
    "kind": "circuit",
    "processor": "0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6",
    "id": "1961",
    "seller": "0xYourWalletAddress"
  }'`}</code>
        </pre>
      </DocSection>
    </DocPage>
  )
}

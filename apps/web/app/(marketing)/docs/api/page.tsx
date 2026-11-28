import type { Metadata } from 'next'
import { DocPage, DocSection } from '@/components/DocPage'
import { anchorConfig, anchorExplorerUrl } from '@/lib/anchor-chain'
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
  const anchor = anchorConfig() // anchoring is documented only while a ZhenAnchor is configured
  const toc = [
    { id: 's1', label: t('GET /api/v1/check', 'GET /api/v1/check 查询接口') },
    { id: 's2', label: t('GET /api/v1/badge/svg', 'GET /api/v1/badge/svg 徽章图') },
    { id: 's3', label: t('POST /api/v1/badge/sign', 'POST /api/v1/badge/sign 签名') },
    { id: 's4', label: t('Agent discovery & CORS', 'AI 代理发现与跨域') },
    ...(anchor ? [{ id: 's5', label: t('Verify a verdict yourself', '自行验证检查结果') }] : []),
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
        { label: t('Hosts', '域名'), value: t('API on the root domain on purpose; pages live on app., docs. and status.', 'API 有意放在根域名；页面在 app.、docs.、status. 子域名') },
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
            'Issues a short-lived (15-minute) EIP-712 signature bound to the caller wallet address (seller), subject, verdictHash, checkedAtBlock, and a 256-bit nonce. Refuses danger verdicts, duplicates, common templates, and hidden findings.',
            '签发有效期 15 分钟的 EIP-712 签名，绑定调用者钱包地址（seller）、subject、verdictHash、checkedAtBlock 与 256 位随机数。高危结果、重复设计、常见模板与未公开检出项将被拒绝签发。',
          )}
        </p>
        <pre className="doc-code">
          <code>{`curl -X POST "https://usezhen.xyz/api/v1/badge/sign" \\
  -H "content-type: application/json" \\
  -d '{
    "kind": "circuit",
    "processor": "0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6",
    "id": "80",
    "seller": "0xYourWalletAddress"
  }'`}</code>
        </pre>
      </DocSection>

      <DocSection id="s4" num="04" title={t('Agent discovery, RSS watchlist & embed', 'AI 代理发现、RSS 订阅与嵌入组件')}>
        <p>
          {t(
            'All read endpoints send Access-Control-Allow-Origin: * and OPTIONS preflight headers so bots, marketplaces, and browser-hosted frontends can query Zhen directly.',
            '所有只读接口均返回 Access-Control-Allow-Origin: * 与 OPTIONS 预检响应头，支持机器人、交易市场与浏览器端前端直接跨域调用。',
          )}
        </p>
        <p>
          {t(
            'Beyond 100 free daily checks per IP/wallet, agents pay $0.005 USD₮0 on /api/v1/check or $0.02 USD₮0 on /api/v1/deep-check (EIP-712 signed) using OKX x402:',
            '超出每日 100 次免费额度后，代理可通过 OKX x402 在 /api/v1/check（$0.005 USD₮0）或 /api/v1/deep-check（$0.02 USD₮0，附带签名回执）自动付费：',
          )}
        </p>
        <pre className="doc-code">
          <code>{`import { wrapFetchWithPayment, x402Client } from '@okxweb3/x402-fetch'
import { ExactEvmScheme } from '@okxweb3/x402-evm/exact/client'

const client = new x402Client().register('eip155:196', new ExactEvmScheme(evmSigner))
const fetchWithPay = wrapFetchWithPayment(fetch, client)
const res = await fetchWithPay('https://usezhen.xyz/api/v1/deep-check?name=1056.2.323')`}</code>
        </pre>
        <ul>
          <li>
            <a href="/openapi.json">/openapi.json</a> — {t('OpenAPI 3.1.0 schema', 'OpenAPI 3.1.0 接口规范')}
          </li>
          <li>
            <a href="/llms.txt">/llms.txt</a> — {t('LLM & agent quick guide', '大模型与 AI 代理接入指南')}
          </li>
          <li>
            <a href="/.well-known/agent.json">/.well-known/agent.json</a> — {t('Agent capability manifest (eip155:196)', 'AI 代理能力清单 (eip155:196)')}
          </li>
          <li>
            <code>GET /api/v1/watch?targets=80.2.323,1056.2.323,task:100&amp;format=rss</code> — {t('Live JSON / RSS 2.0 watchlist alerts (open, no signup)', '实时 JSON / RSS 2.0 关注提醒订阅（免注册）')}
          </li>
          <li>
            <code>POST /api/v1/webhooks</code> — {t('Register up to 3 EIP-712 signed webhooks per address (ZhenAlertWebhook/1/196)', '每个地址最多注册 3 个 EIP-712 签名 Webhook')}
          </li>
          <li>
            <code>&lt;script src=&quot;https://usezhen.xyz/embed.js&quot; data-zhen=&quot;1056.2.323&quot; async&gt;&lt;/script&gt;</code> — {t('Drop-in provenance card widget', '即插即用的链上溯源卡片组件')}
          </li>
        </ul>
        <p>
          {t(
            'The deep-check response carries a signed EIP-712 receipt. Domain: name ZhenDeepCheck, version 1, chainId 196. kind: 1 circuit, 2 netlist, 3 processor. level: 0 clear, 1 caution, 2 danger. Verify it like this:',
            'deep-check 响应附带 EIP-712 签名回执。域：name 为 ZhenDeepCheck，version 为 1，chainId 为 196。kind：1 电路，2 网表，3 处理器。level：0 无问题，1 值得细看，2 发现问题。验证方法：',
          )}
        </p>
        <pre className="doc-code">
          <code>{`import { verifyTypedData } from 'viem'

const { attestation } = await (await fetch('https://usezhen.xyz/api/v1/deep-check?name=1056.2.323')).json()
const m = attestation.message // checkedAtBlock, liveHeadBlock, issuedAt arrive as decimal strings
const ok = await verifyTypedData({
  address: attestation.signer,
  domain: attestation.domain, // { name: 'ZhenDeepCheck', version: '1', chainId: 196 }
  types: {
    DeepCheckReceipt: [
      { name: 'subject', type: 'bytes32' },
      { name: 'kind', type: 'uint8' },
      { name: 'verdictHash', type: 'bytes32' },
      { name: 'level', type: 'uint8' },
      { name: 'checkedAtBlock', type: 'uint64' },
      { name: 'liveHeadBlock', type: 'uint64' },
      { name: 'currentHolder', type: 'address' },
      { name: 'issuedAt', type: 'uint64' },
    ],
  },
  primaryType: 'DeepCheckReceipt',
  message: { ...m, checkedAtBlock: BigInt(m.checkedAtBlock), liveHeadBlock: BigInt(m.liveHeadBlock), issuedAt: BigInt(m.issuedAt) },
  signature: attestation.signature,
})`}</code>
        </pre>
        <pre className="doc-code">
          <code>{`// Register & verify signed Zhen alert webhooks (EIP-712 ZhenAlertWebhook/1/196)
import { keccak256, toBytes, verifyTypedData } from 'viem'

const bodyHash = keccak256(toBytes(rawBody))
const ok = await verifyTypedData({
  address: headers['x-zhen-signer'],
  domain: { name: 'ZhenAlertWebhook', version: '1', chainId: 196 },
  types: {
    AlertEvent: [
      { name: 'eventId', type: 'string' },
      { name: 'webhookId', type: 'string' },
      { name: 'kind', type: 'string' },
      { name: 'severity', type: 'string' },
      { name: 'target', type: 'string' },
      { name: 'block', type: 'uint64' },
      { name: 'timestamp', type: 'uint64' },
      { name: 'bodyHash', type: 'bytes32' },
    ],
  },
  primaryType: 'AlertEvent',
  message: {
    eventId: headers['x-zhen-event-id'],
    webhookId: headers['x-zhen-webhook-id'],
    kind: payload.event.kind,
    severity: payload.event.severity,
    target: payload.event.target,
    block: BigInt(payload.event.block),
    timestamp: BigInt(headers['x-zhen-timestamp']),
    bodyHash,
  },
  signature: headers['x-zhen-signature'],
})`}</code>
        </pre>
      </DocSection>
      {anchor ? (
        <DocSection id="s5" num="05" title={t('Verify a verdict yourself (Merkle anchoring)', '自行验证检查结果（Merkle 锚定）')}>
          <p>
            {t(
              'Each index snapshot has a Merkle root over the public verdict of every circuit and processor. The root is posted to the ZhenAnchor contract on X Layer, so a verdict can be checked against the chain without trusting Zhen’s server. Every verdict page has a “Verify this yourself” panel that does the check in your browser.',
              '每个索引快照都有一个 Merkle 根，覆盖每个电路与处理器的公开检查结果。该根会发布到 X Layer 上的 ZhenAnchor 合约，因此无需信任 Zhen 的服务器，也能对照链上数据检查结果。每个结果页都有“自行验证”面板，在浏览器中完成检查。',
            )}
          </p>
          <ul>
            <li>
              <strong>{t('Contract', '合约')}:</strong> <code>{anchor.address}</code> (eip155:{anchor.chainId}, <a href={anchorExplorerUrl(anchor.address)} rel="noopener noreferrer">{t('explorer', '区块浏览器')}</a>)
            </li>
            <li>
              <strong>{t('Read', '读取')}:</strong> <code>rootAt(uint64 snapshotBlock)</code>, <code>latestRoot()</code>, <code>latestBlock()</code>, <code>anchorCount()</code>
            </li>
            <li>
              <strong>{t('API', '接口')}:</strong>{' '}
              {t(
                '/api/v1/check adds proof and anchor for any verdict that is in the snapshot’s tree. anchor.anchored is false for a snapshot whose root has not been posted yet.',
                '对快照树中的结果，/api/v1/check 会附带 proof 与 anchor。若该快照的根尚未发布，anchor.anchored 为 false。',
              )}
            </li>
          </ul>
          <div className="doc-tbl-wrap">
            <table className="doc-tbl">
              <thead>
                <tr>
                  <th>{t('Part', '部分')}</th>
                  <th>{t('Definition (zhen-merkle-v2)', '定义（zhen-merkle-v2）')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>subjectId</td>
                  <td>
                    <code>keccak256(abi.encode(uint8 1, address processor, uint256 id))</code> {t('for a circuit; the address left-padded to 32 bytes for a processor', '（电路）；处理器则为左补零至 32 字节的地址')}
                  </td>
                </tr>
                <tr>
                  <td>verdictHash</td>
                  <td>
                    <code>keccak256</code> {t('of the canonical JSON', '作用于以下规范 JSON：')} <code>{`{v:2, subject, level, checkedAtBlock, findings:[{code, severity, title, detail, data}]}`}</code> {t('(keys sorted)', '（键已排序）')}.{' '}
                    {t(
                      'The proof covers each finding’s code, severity, English title, English detail and data, so an edited title or detail fails verification. Proofs saved from earlier snapshots carry scheme zhen-merkle-v1 (no title or detail) and still verify with it.',
                      '证明覆盖每条发现的代码、级别、英文标题、英文说明与数据，因此改动标题或说明会导致验证失败。早期快照保存的证明使用 zhen-merkle-v1（不含标题与说明），仍可用该方案验证。',
                    )}
                  </td>
                </tr>
                <tr>
                  <td>leaf</td>
                  <td>
                    <code>keccak256(0x00 ‖ subjectId ‖ verdictHash)</code>
                  </td>
                </tr>
                <tr>
                  <td>node</td>
                  <td>
                    <code>keccak256(0x01 ‖ min(a, b) ‖ max(a, b))</code> {t('so a proof is only the sibling hashes; leaves are sorted by subjectId and an odd node moves up unchanged', '因此证明只含兄弟哈希；叶子按 subjectId 排序，落单节点原样上移')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <pre className="doc-code">
            <code>{`# 1. Get a verdict with its proof
curl "https://usezhen.xyz/api/v1/check?name=1056.2.323"

# 2. Recompute verdictHash from the verdict, build the leaf, fold proof.proof with the node rule,
#    and compare with the root the contract holds for proof.snapshotBlock:
cast call ${anchor.address} "rootAt(uint64)(bytes32)" <snapshotBlock> --rpc-url https://rpc.xlayer.tech

# Or run the independent checker. Download it from this site (it needs only @noble/hashes):
curl -O https://usezhen.xyz/verify.mjs && npm install @noble/hashes
node verify.mjs 1056.2.323 --anchor ${anchor.address} --rpc https://rpc.xlayer.tech`}</code>
          </pre>
          <p>
            {t(
              'A snapshot can be checked once its root has been posted; a newer snapshot shows anchored: false until then. Roots already posted stay on-chain, so a proof saved from an anchored snapshot keeps verifying against rootAt(snapshotBlock).',
              '快照的根发布后即可检查；更新的快照在发布之前显示 anchored: false。已发布的根会一直保留在链上，因此从已锚定快照保存的证明，之后仍可对照 rootAt(snapshotBlock) 验证。',
            )}
          </p>
        </DocSection>
      ) : null}
    </DocPage>
  )
}

import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import type { Verdict } from '@zhen/indexer'
import { LocalNetlistCheck } from '@/components/LocalNetlistCheck'
import { WalletAuditButton } from '@/components/WalletAuditButton'
import { Heat, levelText } from '@/components/VerdictView'
import { topNetlists } from '@/lib/explore'
import { i18n } from '@/lib/i18n'
import type { T } from '@/lib/lang'
import { pathFor } from '@/lib/public-verdict'
import { pageMeta } from '@/lib/share'
import { cases } from '@/lib/showcase'
import { fmt, indexStats } from '@/lib/stats'
import { parseQueryLive } from '@/lib/live-chain'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Check a TapeOut circuit or processor', '检查 TapeOut 电路或处理器'),
    t(
      'Paste a TapeOut name, a processor address or a circuit id. Zhen checks it against every circuit on X Layer.',
      '粘贴 TapeOut 名称、处理器地址或电路编号。Zhen 会和 X Layer 上的每个电路比对。',
    ),
    '/check',
    lang,
  )
}

const POD = '0x87bfca3494aa228ff589ab9b642143a5e8c8f9a6'
const short = (h: string, a = 6, b = 4): string => `${h.slice(0, a)}…${h.slice(-b)}`

/** What each level means, in words a buyer can act on. Never "safe": clear only says these checks found nothing. */
const MEANING: Record<Verdict['level'], readonly [string, string]> = {
  danger: [
    'Same name, different deployer: a processor uses a known processor name (such as FAB-Genisis) but was deployed by a different wallet.',
    '处理器冒名风险：使用了已知处理器名称（如 FAB-Genisis），但部署者钱包不同。',
  ],
  caution: [
    'Factual provenance or mining notice: a duplicate of an earlier circuit, a tie-loss PoD risk, or failing task vectors.',
    '溯源或挖矿提醒：与更早电路重复、存在 PoD 同分落后风险，或未通过任务测试向量。',
  ],
  clear: [
    'Origin design or common template with no same-name, different-deployer processor found in these checks. Zhen does not judge worth.',
    '起源设计或常见模板，且这些检查未发现处理器冒名问题。Zhen 不评判电路价值。',
  ],
}

/** The input error in the page's language. parseQuery writes English. */
function errorText(error: string, t: T): string {
  const index = /^no processor with index (\d+)$/.exec(error)
  if (index) return t(error, `没有编号为 ${index[1]} 的处理器`)
  if (error.startsWith('Paste a processor address')) {
    return t(error, '请粘贴处理器地址、带电路编号的地址 (0x… #1961)，或 TapeOut 名称，例如 1961.2.323。')
  }
  return error
}

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function CheckPage({ searchParams }: { searchParams: Search }) {
  const { lang, t, l } = await i18n()
  const raw = (await searchParams).q
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 200) ?? ''
  const subject = q ? await parseQueryLive(q) : undefined
  if (subject && typeof subject !== 'string') redirect(l(pathFor(subject)))
  const error = typeof subject === 'string' ? errorText(subject, t) : undefined
  const s = indexStats()
  const netlist = topNetlists(1)[0]?.netlistId

  const accepts: readonly { kind: string; shown: string; query: string }[] = [
    { kind: t('Circuit name', '电路名称'), shown: '1056.2.323', query: '1056.2.323' },
    { kind: t('Circuit by address', '地址加电路编号'), shown: `${short(POD)} #1056`, query: `${POD} #1056` },
    {
      kind: t('Processor or wallet', '处理器或钱包'),
      shown: short('0x00586a4c37039acbfc6ac135cadd49367abf390a'),
      query: '0x00586a4c37039acbfc6ac135cadd49367abf390a',
    },
    ...(netlist ? [{ kind: t('Netlist hash', '网表哈希'), shown: short(netlist, 8, 6), query: netlist }] : []),
  ]
  const levels: readonly Verdict['level'][] = ['danger', 'caution', 'clear']
  const all = cases()

  return (
    <>
      <header className="pg-head">
        <h1>{t('Check', '检查')}</h1>
        <p>
          {t(
            `Before you pay for a circuit or processor, check it against all ${fmt(s.circuits)} circuits and ${fmt(s.processors)} processors on X Layer.`,
            `为电路或处理器付款之前，先和 X Layer 上全部 ${fmt(s.circuits)} 个电路、${fmt(s.processors)} 个处理器比对一下。`,
          )}
        </p>
      </header>

      <section className="panel-app ck3" aria-label={t('Check a subject', '检查电路或处理器')}>
        <form action={l('/check')} method="get" role="search" className="ck3__form">
          <label htmlFor="ck3-q" className="ck3__label">
            {t('What the seller gave you', '卖家给你的信息')}
          </label>
          <div className="ck3__row">
            <input
              id="ck3-q"
              name="q"
              defaultValue={q}
              placeholder={t('Circuit name, address, address #id or netlist hash', '电路名称、地址、地址 #编号或网表哈希')}
              autoComplete="off"
              spellCheck={false}
              required
              autoFocus={!q}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'ck3-error' : 'ck3-accepts'}
            />
            <button type="submit" className="btn btn--primary">
              {t('Check', '检查')}
            </button>
          </div>
          {error ? (
            <p id="ck3-error" role="alert" className="ck3__error">
              {error}
            </p>
          ) : null}
        </form>
        <div id="ck3-accepts" className="ck3__accepts">
          <p className="eyebrow">{t('Accepts, try one', '支持以下格式，点一个试试')}</p>
          <ul>
            {accepts.map((a) => (
              <li key={a.kind}>
                <a href={l(`/check?q=${encodeURIComponent(a.query)}`)}>
                  <span>{a.kind}</span>
                  <code>{a.shown}</code>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className="ck3__wallet">
          <div>
            <p className="ck3__wallet-h">{t('Audit your own wallet', '检查你的钱包资产')}</p>
            <p className="ck3__wallet-note">
              {t(
                'Connect OKX Wallet or any browser wallet (read-only) to inspect every circuit you hold and see which qualify for a free launch badge.',
                '只读连接 OKX Wallet 或浏览器钱包，查看你持有的全部电路及哪些符合上线期免费徽章条件。',
              )}
            </p>
          </div>
          <WalletAuditButton lang={lang} />
        </div>
        <LocalNetlistCheck lang={lang} />
      </section>

      <section aria-labelledby="levels-h" className="levels">
        <header className="levels__head">
          <h2 id="levels-h">{t('What a verdict says', '检查结果的含义')}</h2>
          <p>
            {t(
              'Every verdict has one of three levels. These are real cases from the index; each opens its verdict page.',
              '每个检查结果属于三个级别之一。下面是索引中的真实案例，点开可看完整结果。',
            )}
          </p>
        </header>
        <div className="levels__cols">
          {levels.map((lv) => {
            const rows = all.filter((c) => c.verdict.level === lv)
            return (
              <section key={lv} className="level" data-level={lv} aria-label={levelText(lv, lang)}>
                <header className="level__head">
                  <span className="level__title">
                    <Heat level={lv} />
                    {levelText(lv, lang)}
                  </span>
                  <p>{t(...MEANING[lv])}</p>
                </header>
                <ul className="level__list">
                  {rows.map((c) => (
                    <li key={c.query}>
                      <a href={l(c.href)}>
                        <span className="level__name">{c.name.replace(/ · 0x.*$/, '')}</span>
                        <code>{c.query.startsWith('0x') ? short(c.query) : c.query}</code>
                        <span className="level__kind">{c.kind === 'Processor' ? t('Processor', '处理器') : t('Circuit', '电路')}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      </section>
    </>
  )
}

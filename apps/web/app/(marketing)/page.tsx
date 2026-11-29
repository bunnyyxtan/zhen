import { siteLink } from '@/lib/hosts'
import type { Metadata } from 'next'
import { CaseBrowser } from '@/components/CaseBrowser'
import { KitScripts } from '@/components/KitScripts'
import { VerdictView } from '@/components/VerdictView'
import { Arrow, Footer, MAIN, Nav } from '@/components/SiteChrome'
import { i18n } from '@/lib/i18n'
import { getLaunchSwitch, pricingHeadline, pricingMode } from '@/lib/launch-switch'
import { PRICING } from '@/lib/pricing'
import { pageMeta } from '@/lib/share'
import { shareTenths, tenthsText } from '@/lib/shares'
import { cases, panels } from '@/lib/showcase'
import { fmt, indexStats } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Provenance for TapeOut circuits on X Layer', 'X Layer 上 TapeOut 电路的链上溯源'),
    t(
      'Is this TapeOut circuit a copy of an earlier design? Zhen checks before you pay, and you can verify every answer yourself.',
      '这个 TapeOut 电路是不是更早设计的副本？Zhen 在你付款前检查，每个结果都可以自己验证。',
    ),
    '/',
    lang,
  )
}

export default async function Home() {
  const { lang, t, l } = await i18n()
  const sw = await getLaunchSwitch()
  const s = indexStats()
  const rows = cases()
  const p = panels()
  const first = rows[0]!
  const caught = rows.find((r) => r.verdict.findings.some((f) => f.code === 'IMPERSONATES_KNOWN' || f.code === 'NAME_CONTAINS_KNOWN'))

  return (
    <>
      {/* type: software. deal: hero centred, nav-centre, close-word, footer-statement, rhythm dark-band, buttons solid,
          mark arc, palette: the client's heat board (white smoke, peach, coral, red orange, firebrick, black) via start.mjs brand, type funnel. moment: liquid-type on #copies. */}
      <Nav />
      <main id="top" className="flow">
        <section className="hero hero--centred" data-enter aria-labelledby="hero-h">
          <div className="wrap">
            <div className="hero-text">
              <div className="hero__c">
                <a className="pill" href="#cases">
                  <span>
                    {t('X Layer block', 'X Layer 区块')} {fmt(s.block)}
                  </span>
                </a>
                <h1 id="hero-h">{t('Provenance for TapeOut circuits on X Layer', 'X Layer 上 TapeOut 电路的链上溯源')}</h1>
                <p className="hero__lead">
                  {t(
                    'Zhen tells you whether a TapeOut circuit came first, is a copy, or is a look-alike, and anchors each answer on X Layer so you can check it yourself.',
                    'Zhen 告诉你一个 TapeOut 电路是最先出现、是副本，还是相似设计，并把每个结果锚定在 X Layer 上，你可以自己验证。',
                  )}
                </p>
                <p className="hero__lead">
                  {t(
                    `Of ${fmt(s.circuits)} circuits on X Layer, only ${fmt(s.uniqueNetlists)} are different designs; the rest are copies. For each one Zhen shows who made it first, whether it is a common starter template, and who deployed it.`,
                    `X Layer 上的 ${fmt(s.circuits)} 个电路中，只有 ${fmt(s.uniqueNetlists)} 种不同设计，其余都是副本。Zhen 会告诉你每个设计最早是谁做的、是不是常见的入门模板，以及部署者是谁。`,
                  )}
                </p>
                <div className="btn-row">
                  <a className="btn btn--primary" href={siteLink(lang, '/check')}>
                    {t(...MAIN)}
                    <Arrow />
                  </a>
                  <a className="btn btn--secondary" href={siteLink(lang, first.href)}>
                    {t('Try an example', '试一个例子')}
                  </a>
                </div>
              </div>
              <div className="hero__window" data-visual="">
                <div className="ui ui-zhen ck ck--preview" role="figure" aria-label={t(`A Zhen verdict for ${first.name}, as the app shows it`, `应用中 ${first.name} 的 Zhen 检查结果`)}>
                  <div className="ck__bar">
                    <span className="ui-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="ck__crumb">
                      Zhen <i>/</i> {t('Check', '检查')} <i>/</i> <b>{first.name}</b>
                    </span>
                    <a className="ck__open" href={siteLink(lang, first.href)}>
                      {t('Open in the app', '在应用中打开')}
                    </a>
                  </div>
                  <div className="ck__result">
                    <VerdictView verdict={first.verdict} lang={lang} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="try" aria-labelledby="try-h">
          <div className="wrap">
            <h2 id="try-h">{t('Try it in three clicks', '三步试一试')}</h2>
            <ol className="grid" style={{ listStyle: 'none', padding: 0, margin: 'var(--s-4) 0 0' }}>
              <li className="card card--open span-4">
                <h3>{t('1. Open an example', '1. 打开一个例子')}</h3>
                <p>{t(`Start with ${first.name}, a real circuit from the index.`, `从索引里的真实电路 ${first.name} 开始。`)}</p>
              </li>
              <li className="card card--open span-4">
                <h3>{t('2. Read the answer', '2. 看结果')}</h3>
                <p>{t('A plain line tells you if it matches an earlier design or is worth a closer look.', '一行大白话告诉你它是否与更早的设计相同，或是否值得再看一眼。')}</p>
              </li>
              <li className="card card--open span-4">
                <h3>{t('3. Watch it verify', '3. 看它验证通过')}</h3>
                <p>{t('Your browser re-checks the answer against X Layer. A green Verified banner means nobody changed it.', '你的浏览器会对照 X Layer 重新检查结果。绿色的「已验证」横幅表示没人改过它。')}</p>
              </li>
            </ol>
            <div className="btn-row" style={{ marginTop: 'var(--s-5)' }}>
              <a className="btn btn--primary" href={siteLink(lang, first.href)}>
                {t(`Open ${first.name}`, `打开 ${first.name}`)}
                <Arrow />
              </a>
            </div>
          </div>
        </section>

        <section className="section" id="how" aria-labelledby="how-h">
          <div className="wrap">
            <h2 id="how-h">{t('How it works', '如何运作')}</h2>
            <ol className="grid" style={{ listStyle: 'none', padding: 0, margin: 'var(--s-4) 0 0' }}>
              <li className="card card--open span-4">
                <h3>{t('1. We index every circuit', '1. 索引每个电路')}</h3>
                <p>{t('Every TapeOut circuit and processor on X Layer is read from the chain into one snapshot.', '把 X Layer 上每个 TapeOut 电路和处理器从链上读入同一份快照。')}</p>
              </li>
              <li className="card card--open span-4">
                <h3>{t('2. We compare logic and bytes', '2. 比对逻辑与字节')}</h3>
                <p>{t('Same bytes, same behaviour with different wiring, and look-alike processor names are checked against everything earlier.', '相同字节、接线不同但行为相同的设计，以及相似的处理器名称，都会与更早的设计比对。')}</p>
              </li>
              <li className="card card--open span-4">
                <h3>{t('3. We anchor the verdicts', '3. 锚定检查结果')}</h3>
                <p>{t('A Merkle root of all verdicts is posted to X Layer, so anyone can verify one answer without trusting us.', '所有检查结果的 Merkle 根发布到 X Layer，任何人都可以在不信任我们的情况下验证单个结果。')}</p>
              </li>
            </ol>
          </div>
        </section>

        {caught ? (
          <section className="section" id="caught" aria-labelledby="caught-h">
            <div className="wrap">
              <div className="grid" style={{ alignItems: 'center' }}>
                <div className="span-5 stack-4">
                  <h2 id="caught-h">{t('A look-alike, caught', '被识别出的相似设计')}</h2>
                  <p>
                    {t(
                      `${caught.name} reuses the name of a known processor from a different deployer wallet. Zhen flags it on the processor and on every circuit taped out on it.`,
                      `${caught.name} 沿用了已知处理器的名称，但部署者钱包不同。Zhen 会在该处理器及其上每个电路上标出。`,
                    )}
                  </p>
                  <div className="btn-row">
                    <a className="btn btn--secondary" href={siteLink(lang, caught.href)}>
                      {t('Open this verdict', '打开这个结果')}
                      <Arrow />
                    </a>
                  </div>
                </div>
                <div className="span-7">
                  <div className="ui ui-zhen ck ck--preview" role="figure" aria-label={t(`A Zhen verdict for ${caught.name}, as the app shows it`, `应用中 ${caught.name} 的 Zhen 检查结果`)}>
                    <div className="ck__bar">
                      <span className="ui-dots" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                      <span className="ck__crumb">
                        Zhen <i>/</i> {t('Check', '检查')} <i>/</i> <b>{caught.name}</b>
                      </span>
                    </div>
                    <div className="ck__result">
                      <VerdictView verdict={caught.verdict} lang={lang} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <section className="section" id="cases" aria-labelledby="cases-h">
          <div className="wrap">
            <div className="grid">
              <h2 id="cases-h" className="span-5">
                {t('Twelve real checks from the index', '索引中的十二个真实检查')}
              </h2>
              <div className="span-6 start-7 stack-4">
                <p className="measure">
                  {t(
                    `Pick a case to open its verdict. Each is the answer the API gives, read at block ${fmt(s.block)}.`,
                    `选一个案例查看检查结果。每个都是 API 在区块 ${fmt(s.block)} 给出的答案。`,
                  )}
                </p>
                <a className="link" href="#api">
                  {t('Read the API request', '查看 API 请求')}
                </a>
              </div>
            </div>
            <CaseBrowser rows={rows} lang={lang} />
          </div>
        </section>

        <section className="section g2" id="checks" aria-labelledby="checks-h">
          <div className="wrap">
            <div className="g2__row">
              <div className="section-head">
                <h2 id="checks-h">
                  {t('Four checks on every design.', '每个设计都做四项检查。')}{' '}
                  <span className="muted">{t(`Each one against all ${fmt(s.circuits)} circuits.`, `每项都和全部 ${fmt(s.circuits)} 个电路比对。`)}</span>
                </h2>
              </div>
              <div className="grid">
                <article className="card card--open card--row span-6">
                  <h3>{t('Traces every design to its origin', '追溯每个设计的首次流片起点')}</h3>
                  <p>
                    {t(
                      `Circuit #${p.copies.first} was taped out first. ${fmt(p.copies.circuits)} circuits from ${p.copies.wallets} wallets carry the same netlist.`,
                      `电路 #${p.copies.first} 最先流片。来自 ${p.copies.wallets} 个钱包的 ${fmt(p.copies.circuits)} 个电路带有相同的网表。`,
                    )}
                  </p>
                  <div className="panel" role="img" aria-label={t(`Circuit #${p.copies.first} origin, then duplicates with the same netlist`, `电路 #${p.copies.first} 为起点，之后是网表相同的重复电路`)}>
                    <div className="stage stage--fade-b">
                      <div className="at-rise fit mini-host">
                        <div className="ui ui-panel mini" aria-hidden="true">
                          <p className="mini__h">{t('Netlist provenance', '网表溯源')} · FAB-Genisis</p>
                          <div className="mini__row">
                            <b>#{p.copies.first}</b>
                            <span>{t('Taped out first', '最先流片')}</span>
                            <em data-tone="clear">{t('Origin', '首次公开')}</em>
                          </div>
                          {p.copies.rows.map((id) => (
                            <div key={id} className="mini__row">
                              <b>#{id}</b>
                              <span>{t('Same bytes', '字节相同')}</span>
                              <em data-tone="caution">{t('Duplicate', '重复')}</em>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
                <article className="card card--open card--row span-6">
                  <h3>{t('Matches rewired circuits by truth table', '用真值表找出重新接线的电路')}</h3>
                  <p>
                    {t(
                      'Different wiring, same behaviour. Small circuits are compared on every possible input, the full truth table.',
                      '接线不同，行为相同。小电路会在每一种可能的输入上比较，也就是完整真值表。',
                    )}
                  </p>
                  <div className="panel" role="img" aria-label={t('Two circuits with different netlists and the same behaviour fingerprint', '两个网表不同、行为指纹相同的电路')}>
                    <div className="stage stage--fade-b">
                      <div className="at-rise fit mini-host">
                        <div className="ui ui-panel mini" aria-hidden="true">
                          <p className="mini__h">{t('Truth table · proved equal', '真值表 · 已证明相同')}</p>
                          {p.twins.rows.map((tw) => (
                            <div key={tw.name} className="mini__twin">
                              <b>{tw.name}</b>
                              <span>
                                {t('Netlist', '网表')} <code>{tw.netlist}</code>
                              </span>
                              <span>
                                {t('Behaviour', '行为')} <code data-same>{tw.fp}</code>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
            </div>
            <div className="g2__row">
              <div className="grid">
                <article className="card card--open card--row span-6">
                  <h3>{t('Ranks mining circuits by cost', '按成本给挖矿电路排名')}</h3>
                  <p>
                    {t(
                      `Every PoD design runs against FabX’s own test vectors. ${fmt(s.podFailing)} of ${fmt(s.podDesigns)} fail their task.`,
                      `每个 PoD 设计都用 FabX 自己的测试向量运行。${fmt(s.podDesigns)} 个中有 ${fmt(s.podFailing)} 个没有通过任务。`,
                    )}
                  </p>
                  <div className="panel" role="img" aria-label={t(`Designs for task ${p.rank.task} ranked by cost`, `任务 ${p.rank.task} 的设计按成本排名`)}>
                    <div className="stage stage--fade-b">
                      <div className="at-rise fit mini-host">
                        <div className="ui ui-panel mini" aria-hidden="true">
                          <p className="mini__h">{p.rank.task} · {t('lowest cost wins', '成本最低者胜')}</p>
                          {p.rank.rows.map((r) => (
                            <div key={r.rank} className="mini__row">
                              <b>{r.rank}</b>
                              <span>{t('Circuit', '电路')} #{r.circuit}</span>
                              <em data-tone={r.rank === 1 ? 'clear' : 'info'}>C {fmt(r.cost)}</em>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
                <article className="card card--open card--row span-6">
                  <h3>{t('Look-alike processors by deployer', '按部署者识别同名处理器')}</h3>
                  <p>
                    {t(
                      `${p.lookalikes.rows.length - 1} processors from other wallets share the name FAB-Genisis. Zhen checks who deployed each one.`,
                      `另有 ${p.lookalikes.rows.length - 1} 个来自其他钱包的处理器共用名称 FAB-Genisis。Zhen 会核对每一个的部署者。`,
                    )}
                  </p>
                  <div className="panel" role="img" aria-label={t('Processors named FAB-Genisis and their deployers', '名为 FAB-Genisis 的处理器及其部署者')}>
                    <div className="stage stage--fade-b">
                      <div className="at-rise fit mini-host">
                        <div className="ui ui-panel mini" aria-hidden="true">
                          <p className="mini__h">{t('Processors named FAB-Genisis', '名为 FAB-Genisis 的处理器')}</p>
                          {p.lookalikes.rows.map((r) => (
                            <div key={r.address} className="mini__row">
                              <b>{r.address}</b>
                              <span>{t('Deployer', '部署者')} {r.deployer}</span>
                              <em data-tone={r.official ? 'clear' : 'danger'}>{r.official ? 'FabX' : t('Different deployer', '部署者不同')}</em>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section className="section statement" id="copies" aria-labelledby="copies-h">
          <div className="wrap">
            <div data-moment="liquid-type" className="section-head statement__head">
              <h2 id="copies-h" className="mo-lt__type">
                {t(`${fmt(s.uniqueNetlists)} distinct designs in ${fmt(s.circuits)} circuits`, `${fmt(s.circuits)} 个电路中，共有 ${fmt(s.uniqueNetlists)} 种不同设计`)}
              </h2>
              <p>
                {t(
                  `Every indexed circuit on X Layer falls into one of six provenance readings: ${fmt(s.provenance.origin)} origin tape-outs, ${fmt(s.provenance.referenceDesign)} PoD reference-cost designs, ${fmt(s.provenance.commonTemplate)} common templates, ${fmt(s.provenance.ownRemint)} own-wallet re-mints, ${fmt(s.provenance.trivialDesign)} tiny designs (4 gates or fewer), and ${fmt(s.provenance.duplicate)} later duplicates.`,
                  `X Layer 上每个已索引电路都归入六类溯源结果之一：${fmt(s.provenance.origin)} 个首次流片起点、${fmt(s.provenance.referenceDesign)} 个 PoD 参考成本设计、${fmt(s.provenance.commonTemplate)} 个常见模板、${fmt(s.provenance.ownRemint)} 个同钱包再次铸造、${fmt(s.provenance.trivialDesign)} 个极简设计（不超过 4 个门），以及 ${fmt(s.provenance.duplicate)} 个后续重复设计。`,
                )}
              </p>
            </div>
            {(() => {
              const cats = [
                { key: 'origin', count: s.provenance.origin, label: t('origin tape-outs', '首次流片起点') },
                { key: 'ref', count: s.provenance.referenceDesign, label: t('reference designs', 'PoD 参考设计') },
                { key: 'tpl', count: s.provenance.commonTemplate, label: t('common templates', '常见共用模板') },
                { key: 'remint', count: s.provenance.ownRemint, label: t('own re-mints', '同钱包再次铸造') },
                { key: 'trivial', count: s.provenance.trivialDesign, label: t('tiny designs (<=4 gates)', '极简设计（<=4 门）') },
                { key: 'dup', count: s.provenance.duplicate, label: t('later duplicates', '后续重复设计') },
              ] as const
              const tenths = shareTenths(cats.map((c) => c.count))
              return (
                <div
                  className="share"
                  role="img"
                  aria-label={t(
                    `All ${fmt(s.circuits)} circuits broken down into ${fmt(s.provenance.origin)} origin tape-outs, ${fmt(s.provenance.referenceDesign)} reference designs, ${fmt(s.provenance.commonTemplate)} common templates, ${fmt(s.provenance.ownRemint)} own re-mints, ${fmt(s.provenance.trivialDesign)} tiny designs, and ${fmt(s.provenance.duplicate)} later duplicates (100%).`,
                    `全部 ${fmt(s.circuits)} 个电路分为：${fmt(s.provenance.origin)} 个首次流片起点、${fmt(s.provenance.referenceDesign)} 个参考设计、${fmt(s.provenance.commonTemplate)} 个常见模板、${fmt(s.provenance.ownRemint)} 个同钱包再次铸造、${fmt(s.provenance.trivialDesign)} 个极简设计与 ${fmt(s.provenance.duplicate)} 个后续重复设计（合计 100%）。`,
                  )}
                >
                  <div className="share__bar" aria-hidden="true">
                    {cats.map((c, i) =>
                      c.count > 0 ? (
                        <i
                          key={c.key}
                          className="share__seg"
                          data-cat={c.key}
                          style={{ flex: `${c.count} 0 0%` }}
                          title={`${fmt(c.count)} ${c.label} (${tenthsText(tenths[i])}%)`}
                        />
                      ) : null,
                    )}
                  </div>
                  <div className="share__legend" aria-hidden="true">
                    {cats.map((c, i) => (
                      <span key={c.key} className="share__item">
                        <i className="share__dot" data-cat={c.key} />
                        <span>
                          <b>{fmt(c.count)}</b> {c.label}{' '}
                          <span className="share__pct">({tenthsText(tenths[i])}%)</span>
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )
            })()}
          </div>
        </section>

        <section className="section ground-inverse" id="api" aria-labelledby="api-h">
          <div className="wrap">
            <div className="grid">
              <div className="span-5 stack-5">
                <h2 id="api-h">{t('The provenance API for humans, marketplaces and agents', '面向开发者、交易市场与 AI 代理的溯源 API')}</h2>
                <p className="measure">
                  {pricingMode(sw) === 'deep-only'
                    ? t(
                        `Free for humans on the web, and /check is free. Signed deep checks cost $${PRICING.deepCheckUsd} ${PRICING.tokenSymbol} each via OKX x402 on X Layer. First ${PRICING.freeBadgesCap} badges free, then ${PRICING.badgeFeeAfterCapOkb} OKB. Alerts: ${PRICING.alertsStatus.toLowerCase()}.`,
                        `网页端与 /check 免费。签名深度检查通过 OKX x402 在 X Layer 按次收费 $${PRICING.deepCheckUsd} ${PRICING.tokenSymbol}。前 ${PRICING.freeBadgesCap} 枚徽章免费，之后 ${PRICING.badgeFeeAfterCapOkb} OKB。推送提醒：即将推出。`,
                      )
                    : t(
                    `Free for humans on the web and ${PRICING.freeDailyChecks} free API checks/day. Beyond quota: $${PRICING.standardCheckUsd} ${PRICING.tokenSymbol} per standard check and $${PRICING.deepCheckUsd} ${PRICING.tokenSymbol} per signed deep check via OKX x402 on X Layer. First ${PRICING.freeBadgesCap} badges free, then ${PRICING.badgeFeeAfterCapOkb} OKB. Alerts: ${PRICING.alertsStatus.toLowerCase()}.`,
                    `网页端对人类永久免费，API 每日免费 ${PRICING.freeDailyChecks} 次。超出后通过 OKX x402 在 X Layer 按次结算：标准检查 $${PRICING.standardCheckUsd} ${PRICING.tokenSymbol}，签名深度检查 $${PRICING.deepCheckUsd} ${PRICING.tokenSymbol}。前 ${PRICING.freeBadgesCap} 枚徽章免费，之后 ${PRICING.badgeFeeAfterCapOkb} OKB。推送提醒：即将推出。`,
                  )}{' '}
                  <strong>{pricingMode(sw) === 'free' ? pricingHeadline('free', t) : null}</strong>
                </p>
                <div className="btn-row">
                  <a className="btn btn--secondary" href="/openapi.json">
                    OpenAPI 3.1
                  </a>
                  <a className="btn btn--secondary" href="/llms.txt">
                    llms.txt
                  </a>
                  <a className="btn btn--secondary" href={siteLink(lang, '/usage')}>
                    {t('Usage & proof', '用量证明')}
                  </a>
                </div>
              </div>
              <div className="span-6 start-7">
                <div className="ui code-win" data-visual="" role="img" aria-label={t('A request to the Zhen check API and its JSON answer', '一次 Zhen 检查 API 请求及其 JSON 返回')}>
                  <div className="ck__bar" aria-hidden="true">
                    <span className="ui-dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="ck__crumb">GET /api/v1/check</span>
                  </div>
                  <pre aria-hidden="true">
                    <code>
                      <span className="c-dim">$ </span>curl <span className="c-str">&quot;https://usezhen.xyz/api/v1/check?name={first.query}&quot;</span>
                      {'\n\n{\n  "ok": true,\n  "verdict": {\n    "level": '}
                      <span className="c-key">&quot;{first.verdict.level}&quot;</span>
                      {',\n    "findings": [\n'}
                      {first.verdict.findings.map((f, i) => (
                        <span key={f.code}>
                          {'      { "code": '}
                          <span className="c-str">&quot;{f.code}&quot;</span>
                          {', "severity": '}
                          <span className="c-str">&quot;{f.severity}&quot;</span>
                          {i < first.verdict.findings.length - 1 ? ' },\n' : ' }\n'}
                        </span>
                      ))}
                      {'    ],\n    "checkedAtBlock": '}
                      <span className="c-key">{first.verdict.checkedAtBlock}</span>
                      {',\n    "verdictHash": '}
                      <span className="c-str">&quot;{first.verdict.verdictHash.slice(0, 18)}…&quot;</span>
                      {'\n  }\n}'}
                    </code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="questions" aria-labelledby="questions-h">
          <div className="wrap">
            <div className="grid">
              <div className="span-5 stack-4">
                <h2 id="questions-h">{t('Questions', '常见问题')}</h2>
                <p>{t('About the data behind each verdict.', '关于每个检查结果背后的数据。')}</p>
              </div>
              <div className="span-6 start-7 faq">
                {[
                  [
                    t('Where does Zhen’s data come from?', 'Zhen 的数据从哪里来？'),
                    t(
                      'From the TapeOut factory contract on X Layer and FabX’s public PoD task data. Nothing comes from the seller.',
                      '来自 X Layer 上的 TapeOut 工厂合约和 FabX 公开的 PoD 任务数据。没有任何数据来自卖家。',
                    ),
                  ],
                  [
                    t('How fresh is Zhen’s index?', 'Zhen 的索引有多新？'),
                    t(
                      `This snapshot was read at X Layer block ${fmt(s.block)}. Every verdict shows the block it was checked at.`,
                      `这个快照读取于 X Layer 区块 ${fmt(s.block)}。每个检查结果都会显示它检查时的区块。`,
                    ),
                  ],
                  [
                    t('What does “No issues found” mean for a circuit?', '“没有发现问题”是什么意思？'),
                    t(
                      'It means none of these checks found a problem. Zhen does not judge what a circuit is worth.',
                      '意思是这些检查都没有发现问题。Zhen 不评判电路值多少钱。',
                    ),
                  ],
                  [
                    t('Can Zhen see designs that are not public yet?', 'Zhen 能看到还没公开的设计吗？'),
                    t(
                      'No. FabX mining designs are committed as a sealed hash and revealed later. Zhen compares only taped-out circuits, so “no public copy” never means nobody submitted the design earlier.',
                      '不能。FabX 的挖矿设计先以密封哈希提交，之后才公开。Zhen 只比对已流片的电路，所以“没有公开副本”不代表没人更早提交过这个设计。',
                    ),
                  ],
                  [
                    t('Is Zhen part of TapeOut or FabX?', 'Zhen 属于 TapeOut 或 FabX 吗？'),
                    t(
                      'No. Zhen is an independent tool built for X Layer TapeOut Accelerate. It reads their public contracts and data.',
                      '不属于。Zhen 是为 X Layer TapeOut Accelerate 做的独立工具，只读取它们公开的合约和数据。',
                    ),
                  ],
                ].map(([q, a]) => (
                  <div key={q} className="faq__item">
                    <h3>{q}</h3>
                    <p>{a}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer closing />
      <KitScripts />
    </>
  )
}

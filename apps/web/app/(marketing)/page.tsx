import type { Metadata } from 'next'
import { CaseBrowser } from '@/components/CaseBrowser'
import { KitScripts } from '@/components/KitScripts'
import { VerdictView } from '@/components/VerdictView'
import { Arrow, Footer, MAIN, Nav } from '@/components/SiteChrome'
import { i18n } from '@/lib/i18n'
import { pageMeta } from '@/lib/share'
import { cases, panels } from '@/lib/showcase'
import { fmt, indexStats } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Copy checks for TapeOut circuits on X Layer', 'X Layer 上 TapeOut 电路的副本检查'),
    t(
      'Before you buy a TapeOut circuit or processor, Zhen tells you if it is a copy, a look-alike or a losing mining design, from the whole X Layer index.',
      '买 TapeOut 电路或处理器之前，Zhen 根据整个 X Layer 索引告诉你：它是不是副本、是不是同名处理器、挖矿设计会不会输。',
    ),
    '/',
    lang,
  )
}

export default async function Home() {
  const { lang, t, l } = await i18n()
  const s = indexStats()
  const rows = cases()
  const p = panels()
  const first = rows[0]!

  return (
    <>
      {/* type: software. deal: hero centred, nav-centre, close-word, footer-statement, rhythm dark-band, buttons solid,
          mark arc, palette: the client's heat board (white smoke, peach, coral, red orange, firebrick, black) via start.mjs brand, type funnel. moment: liquid-type on #copies. */}
      <Nav />
      <main id="top">
        <section className="hero hero--centred" data-enter aria-labelledby="hero-h">
          <div className="wrap">
            <div className="hero-text">
              <div className="hero__c">
                <a className="pill" href="#cases">
                  <span>
                    {t('X Layer block', 'X Layer 区块')} {fmt(s.block)}
                  </span>
                </a>
                <h1 id="hero-h">{t('Copy checks for TapeOut circuits', 'TapeOut 电路的副本检查')}</h1>
                <p className="hero__lead">
                  {t(
                    `Zhen reads all ${fmt(s.processors)} processors and ${fmt(s.circuits)} circuits on X Layer, then tells a buyer if a circuit is a copy, a look-alike or a losing mining design.`,
                    `Zhen 读取 X Layer 上全部 ${fmt(s.processors)} 个处理器和 ${fmt(s.circuits)} 个电路，然后告诉买家：电路是不是副本、处理器是不是同名的、挖矿设计会不会输。`,
                  )}
                </p>
                <div className="btn-row">
                  <a className="btn btn--primary" href={l('/check')}>
                    {t(...MAIN)}
                    <Arrow />
                  </a>
                  <a className="btn btn--secondary" href="#cases">
                    {t('See real cases', '看真实案例')}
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
                    <a className="ck__open" href={l(first.href)}>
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
                  <h3>{t('Finds the first public circuit with each netlist', '找到每个网表第一个公开的电路')}</h3>
                  <p>
                    {t(
                      `Circuit #${p.copies.first} was taped out first. ${fmt(p.copies.circuits)} circuits from ${p.copies.wallets} wallets carry the same netlist.`,
                      `电路 #${p.copies.first} 最先流片。来自 ${p.copies.wallets} 个钱包的 ${fmt(p.copies.circuits)} 个电路带有相同的网表。`,
                    )}
                  </p>
                  <div className="panel" role="img" aria-label={t(`Circuit #${p.copies.first} first, then copies with the same netlist`, `电路 #${p.copies.first} 在先，之后是网表相同的副本`)}>
                    <div className="stage stage--fade-b">
                      <div className="at-rise fit mini-host">
                        <div className="ui ui-panel mini" aria-hidden="true">
                          <p className="mini__h">{t('Netlist holders', '网表持有者')} · FAB-Genisis</p>
                          <div className="mini__row">
                            <b>#{p.copies.first}</b>
                            <span>{t('Taped out first', '最先流片')}</span>
                            <em data-tone="clear">{t('First public', '最先公开')}</em>
                          </div>
                          {p.copies.rows.map((id) => (
                            <div key={id} className="mini__row">
                              <b>#{id}</b>
                              <span>{t('Same bytes', '字节相同')}</span>
                              <em data-tone="danger">{t('Copy', '副本')}</em>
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
                      `${p.lookalikes.rows.length - 1} processors from other wallets copy the name FAB-Genisis. Zhen checks who deployed each one.`,
                      `另有 ${p.lookalikes.rows.length - 1} 个来自其他钱包的处理器也叫 FAB-Genisis。Zhen 会核对每一个的部署者。`,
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
                              <em data-tone={r.official ? 'clear' : 'danger'}>{r.official ? 'FabX' : t('Look-alike', '同名')}</em>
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
                {t(`${fmt(s.copies)} circuits are copies`, `${fmt(s.copies)} 个电路是副本`)}
              </h2>
              <p>
                {t(
                  `${fmt(s.circuits)} circuits on X Layer share ${fmt(s.uniqueNetlists)} netlists. A listing never says which one was taped out first.`,
                  `X Layer 上的 ${fmt(s.circuits)} 个电路共用 ${fmt(s.uniqueNetlists)} 个网表。挂单从不告诉你哪一个最先流片。`,
                )}
              </p>
            </div>
            <div
              className="share"
              role="img"
              aria-label={t(`${fmt(s.copies)} of ${fmt(s.circuits)} circuits repeat a netlist an earlier circuit carries`, `${fmt(s.circuits)} 个电路中有 ${fmt(s.copies)} 个重复了更早电路的网表`)}
            >
              <div className="share__bar" aria-hidden="true">
                <i style={{ width: `${(s.copies / s.circuits) * 100}%` }} />
              </div>
              <div className="share__legend" aria-hidden="true">
                <span>
                  <b>{fmt(s.copies)}</b> {t('repeat an earlier circuit', '个重复了更早的电路')}
                </span>
                <span>
                  <b>{fmt(s.circuits - s.copies)}</b> {t('were the first public circuit with their netlist', '个是该网表第一个公开的电路')}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="section ground-inverse" id="api" aria-labelledby="api-h">
          <div className="wrap">
            <div className="grid">
              <div className="span-5 stack-5">
                <h2 id="api-h">{t('The check API for marketplaces and bots', '给交易市场和机器人用的检查 API')}</h2>
                <p className="measure">
                  {t(
                    'Send a TapeOut name, a processor or a netlist hash. The answer carries the block it was read at and a verdict hash to compare later.',
                    '发送 TapeOut 名称、处理器或网表哈希。返回结果带有读取时的区块和一个结果哈希，方便以后比对。',
                  )}
                </p>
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
                      <span className="c-dim">$ </span>curl <span className="c-str">&quot;/api/v1/check?name={first.query}&quot;</span>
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

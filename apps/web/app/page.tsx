import { CaseBrowser } from '@/components/CaseBrowser'
import { Checker } from '@/components/Checker'
import type { Example } from '@/components/Checker'
import { KitScripts } from '@/components/KitScripts'
import { cases, panels } from '@/lib/showcase'
import { fmt, indexStats } from '@/lib/stats'

export const dynamic = 'force-dynamic'

const EXAMPLES: readonly Example[] = [
  { label: 'A copied circuit', query: '1961.2.323' },
  { label: 'A look-alike processor', query: '0x00586a4c37039acbfc6ac135cadd49367abf390a' },
  { label: 'No public copy', query: '30.2.275' },
]

const MAIN = 'Check a circuit'

function Arrow() {
  return (
    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
      <path className="m-arrow__stem" d="M1 6h8" />
      <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  )
}

function Logo() {
  return (
    <a className="nav__logo" href="#top">
      <span className="mark" data-mark="arc" aria-hidden="true" />
      Zhen
    </a>
  )
}

function Nav() {
  const words = [
    ['#cases', 'Cases'],
    ['#checks', 'Checks'],
    ['#api', 'API'],
    ['#questions', 'Questions'],
  ] as const
  return (
    <header className="nav nav--centre">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">
          Skip to content
        </a>
        <Logo />
        <nav className="nav__links" aria-label="Main">
          {words.map(([href, label]) => (
            <div key={href} className="nav__item">
              <a className="nav__link" href={href}>
                {label}
              </a>
            </div>
          ))}
        </nav>
        <div className="nav__actions">
          <a className="btn btn--primary" href="#check">
            {MAIN}
          </a>
        </div>
        <button className="nav__toggle" type="button" aria-expanded="false" aria-label="Menu">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  )
}

export default function Home() {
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
                  <span>X Layer block {fmt(s.block)}</span>
                </a>
                <h1 id="hero-h">Copy checks for TapeOut circuits</h1>
                <p className="hero__lead">
                  Zhen reads all {fmt(s.processors)} processors and {fmt(s.circuits)} circuits on X Layer, then tells a buyer if a circuit is a
                  copy, a look-alike or a losing mining design.
                </p>
                <div className="btn-row">
                  <a className="btn btn--primary" href="#check">
                    {MAIN}
                    <Arrow />
                  </a>
                  <a className="btn btn--secondary" href="#cases">
                    See real cases
                  </a>
                </div>
              </div>
              <div className="hero__window" data-visual="">
                <Checker examples={EXAMPLES} initial={first.verdict} initialQuery={first.query} />
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="cases" aria-labelledby="cases-h">
          <div className="wrap">
            <div className="grid">
              <h2 id="cases-h" className="span-5">
                Twelve real checks from the index
              </h2>
              <div className="span-6 start-7 stack-4">
                <p className="measure">
                  Pick a case to open its verdict. Each is the answer the API gives, read at block {fmt(s.block)}.
                </p>
                <a className="link" href="#api">
                  Read the API request
                </a>
              </div>
            </div>
            <CaseBrowser rows={rows} />
          </div>
        </section>

        <section className="section g2" id="checks" aria-labelledby="checks-h">
          <div className="wrap">
            <div className="g2__row">
              <div className="section-head">
                <h2 id="checks-h">
                  Four checks on every design. <span className="muted">Each one against all {fmt(s.circuits)} circuits.</span>
                </h2>
              </div>
              <div className="grid">
                <article className="card card--open card--row span-6">
                  <h3>Finds the first public circuit with each netlist</h3>
                  <p>
                    Circuit #{p.copies.first} was taped out first. {fmt(p.copies.circuits)} circuits from {p.copies.wallets} wallets carry the same netlist.
                  </p>
                  <div className="panel" role="img" aria-label={`Circuit #${p.copies.first} first, then copies with the same netlist`}>
                    <div className="stage stage--fade-b">
                      <div className="at-rise fit mini-host">
                        <div className="ui ui-panel mini" aria-hidden="true">
                          <p className="mini__h">Netlist holders · FAB-Genisis</p>
                          <div className="mini__row">
                            <b>#{p.copies.first}</b>
                            <span>Taped out first</span>
                            <em data-tone="clear">First public</em>
                          </div>
                          {p.copies.rows.map((id) => (
                            <div key={id} className="mini__row">
                              <b>#{id}</b>
                              <span>Same bytes</span>
                              <em data-tone="danger">Copy</em>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
                <article className="card card--open card--row span-6">
                  <h3>Matches rewired circuits by truth table</h3>
                  <p>Different wiring, same behaviour. Small circuits are compared on every possible input, the full truth table.</p>
                  <div className="panel" role="img" aria-label="Two circuits with different netlists and the same behaviour fingerprint">
                    <div className="stage stage--fade-b">
                      <div className="at-rise fit mini-host">
                        <div className="ui ui-panel mini" aria-hidden="true">
                          <p className="mini__h">Truth table · proved equal</p>
                          {p.twins.rows.map((t) => (
                            <div key={t.name} className="mini__twin">
                              <b>{t.name}</b>
                              <span>
                                Netlist <code>{t.netlist}</code>
                              </span>
                              <span>
                                Behaviour <code data-same>{t.fp}</code>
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
                  <h3>Ranks mining circuits by cost</h3>
                  <p>
                    Every PoD design runs against FabX&rsquo;s own test vectors. {fmt(s.podFailing)} of {fmt(s.podDesigns)} fail their task.
                  </p>
                  <div className="panel" role="img" aria-label={`Designs for task ${p.rank.task} ranked by cost`}>
                    <div className="stage stage--fade-b">
                      <div className="at-rise fit mini-host">
                        <div className="ui ui-panel mini" aria-hidden="true">
                          <p className="mini__h">{p.rank.task} · lowest cost wins</p>
                          {p.rank.rows.map((r) => (
                            <div key={r.rank} className="mini__row">
                              <b>{r.rank}</b>
                              <span>Circuit #{r.circuit}</span>
                              <em data-tone={r.rank === 1 ? 'clear' : 'info'}>C {fmt(r.cost)}</em>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
                <article className="card card--open card--row span-6">
                  <h3>Look-alike processors by deployer</h3>
                  <p>
                    {p.lookalikes.rows.length - 1} processors from other wallets copy the name FAB-Genisis. Zhen checks who deployed each one.
                  </p>
                  <div className="panel" role="img" aria-label="Processors named FAB-Genisis and their deployers">
                    <div className="stage stage--fade-b">
                      <div className="at-rise fit mini-host">
                        <div className="ui ui-panel mini" aria-hidden="true">
                          <p className="mini__h">Processors named FAB-Genisis</p>
                          {p.lookalikes.rows.map((r) => (
                            <div key={r.address} className="mini__row">
                              <b>{r.address}</b>
                              <span>Deployer {r.deployer}</span>
                              <em data-tone={r.official ? 'clear' : 'danger'}>{r.official ? 'FabX' : 'Look-alike'}</em>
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
                {fmt(s.copies)} circuits are copies
              </h2>
              <p>
                {fmt(s.circuits)} circuits on X Layer share {fmt(s.uniqueNetlists)} netlists. A listing never says which one was taped out
                first.
              </p>
            </div>
            <div
              className="share"
              role="img"
              aria-label={`${fmt(s.copies)} of ${fmt(s.circuits)} circuits repeat a netlist an earlier circuit carries`}
            >
              <div className="share__bar" aria-hidden="true">
                <i style={{ width: `${(s.copies / s.circuits) * 100}%` }} />
              </div>
              <div className="share__legend" aria-hidden="true">
                <span>
                  <b>{fmt(s.copies)}</b> repeat an earlier circuit
                </span>
                <span>
                  <b>{fmt(s.circuits - s.copies)}</b> were the first public circuit with their netlist
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="section ground-inverse" id="api" aria-labelledby="api-h">
          <div className="wrap">
            <div className="grid">
              <div className="span-5 stack-5">
                <h2 id="api-h">The check API for marketplaces and bots</h2>
                <p className="measure">
                  Send a TapeOut name, a processor or a netlist hash. The answer carries the block it was read at and a verdict hash to compare
                  later.
                </p>
              </div>
              <div className="span-6 start-7">
                <div className="ui code-win" data-visual="" role="img" aria-label="A request to the Zhen check API and its JSON answer">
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
                <h2 id="questions-h">Questions</h2>
                <p>About the data behind each verdict.</p>
              </div>
              <div className="span-6 start-7 faq">
                {[
                  ['Where does Zhen’s data come from?', 'From the TapeOut factory contract on X Layer and FabX’s public PoD task data. Nothing comes from the seller.'],
                  ['How fresh is Zhen’s index?', `This snapshot was read at X Layer block ${fmt(s.block)}. Every verdict shows the block it was checked at.`],
                  ['What does “No issues found” mean for a circuit?', 'It means none of these checks found a problem. Zhen does not judge what a circuit is worth.'],
                  ['Can Zhen see designs that are not public yet?', 'No. FabX mining designs are committed as a sealed hash and revealed later. Zhen compares only taped-out circuits, so “no public copy” never means nobody submitted the design earlier.'],
                  ['Is Zhen part of TapeOut or FabX?', 'No. Zhen is an independent tool built for X Layer TapeOut Accelerate. It reads their public contracts and data.'],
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

      <footer className="footer closing footer--statement" id="contact" aria-labelledby="close-h">
        <div className="wrap">
          <div className="closing__cta close--word">
            <div className="section-head--split">
              <div>
                <h2 id="close-h">Check a circuit before you pay</h2>
                <p className="t-lead">Free, with no wallet and no sign-up.</p>
              </div>
              <a className="btn btn--primary" href="#check">
                {MAIN}
                <Arrow />
              </a>
            </div>
            <p className="close__word" aria-hidden="true">
              zhen
            </p>
          </div>
          <div className="closing__links">
            <div className="grid">
              <div className="span-4 stack-4">
                <Logo />
                <p className="footer__lede">Copy checks for TapeOut circuits on X Layer.</p>
              </div>
              <div className="span-2 footer__col">
                <h3>Product</h3>
                <ul>
                  <li>
                    <a href="#cases">Cases</a>
                  </li>
                  <li>
                    <a href="#checks">Checks</a>
                  </li>
                  <li>
                    <a href="#api">API</a>
                  </li>
                </ul>
              </div>
              <div className="span-2 footer__col">
                <h3>Sources</h3>
                <ul>
                  <li>
                    <a href="https://www.okx.com/web3/explorer/xlayer/address/0x1f09daefa827f02cbb40967cc91b259763760761" rel="noopener noreferrer">
                      TapeOut factory
                    </a>
                  </li>
                  <li>
                    <a href="https://fabx.tech" rel="noopener noreferrer">
                      FabX PoD
                    </a>
                  </li>
                </ul>
              </div>
              <div className="span-2 footer__col">
                <h3>Help</h3>
                <ul>
                  <li>
                    <a href="#questions">Questions</a>
                  </li>
                </ul>
              </div>
              <div className="span-2 footer__col">
                <h3>Event</h3>
                <ul>
                  <li>
                    <a href="https://web3.okx.com/xlayer/build-x-series" rel="noopener noreferrer">
                      TapeOut Accelerate
                    </a>
                  </li>
                </ul>
              </div>
            </div>
            <div className="footer__legal">
              <span>&copy; 2026 Zhen. Not affiliated with TapeOut or FabX.</span>
            </div>
          </div>
        </div>
      </footer>
      <KitScripts />
    </>
  )
}

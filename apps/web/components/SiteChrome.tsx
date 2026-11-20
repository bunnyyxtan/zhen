export const MAIN = 'Check a circuit'

export function Arrow() {
  return (
    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
      <path className="m-arrow__stem" d="M1 6h8" />
      <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  )
}

export function Logo() {
  return (
    <a className="nav__logo" href="/">
      <span className="mark" data-mark="arc" aria-hidden="true" />
      Zhen
    </a>
  )
}

const LINKS = [
  ['/#cases', 'Cases'],
  ['/#checks', 'How it works'],
  ['/#api', 'API'],
] as const

export function Nav() {
  return (
    <header className="nav nav--centre">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">
          Skip to content
        </a>
        <Logo />
        <nav className="nav__links" aria-label="Main">
          {LINKS.map(([href, label]) => (
            <div key={href} className="nav__item">
              <a className="nav__link" href={href}>
                {label}
              </a>
            </div>
          ))}
        </nav>
        <div className="nav__actions">
          <a className="btn btn--primary" href="/app">
            Open app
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

const COLUMNS: readonly { title: string; links: readonly (readonly [string, string, boolean?])[] }[] = [
  {
    title: 'Product',
    links: [
      ['/app', 'Open the app'],
      ['/check', 'Check a circuit'],
      ['/p', 'Processors'],
      ['/#api', 'API'],
    ],
  },
  {
    title: 'Sources',
    links: [
      ['https://www.okx.com/web3/explorer/xlayer/address/0x1f09daefa827f02cbb40967cc91b259763760761', 'TapeOut factory', true],
      ['https://fabx.tech', 'FabX PoD', true],
    ],
  },
  { title: 'Help', links: [['/#questions', 'Questions']] },
  { title: 'Event', links: [['https://web3.okx.com/xlayer/build-x-series', 'TapeOut Accelerate', true]] },
]

/** Site footer. The landing page adds the closing call to action above the links; app pages show the links only. */
export function Footer({ closing = false }: { closing?: boolean }) {
  return (
    <footer className={closing ? 'footer closing footer--statement' : 'footer footer--slim'} id="contact" aria-labelledby={closing ? 'close-h' : undefined}>
      <div className="wrap">
        {closing ? (
          <div className="closing__cta close--word">
            <div className="section-head--split">
              <div>
                <h2 id="close-h">Check a circuit before you pay</h2>
                <p className="t-lead">Free, with no wallet and no sign-up.</p>
              </div>
              <a className="btn btn--primary" href="/check">
                {MAIN}
                <Arrow />
              </a>
            </div>
            <p className="close__word" aria-hidden="true">
              zhen
            </p>
          </div>
        ) : null}
        <div className="closing__links">
          <div className="grid">
            <div className="span-4 stack-4">
              <Logo />
              <p className="footer__lede">Copy checks for TapeOut circuits on X Layer.</p>
            </div>
            {COLUMNS.map((c) => (
              <div key={c.title} className="span-2 footer__col">
                <h3>{c.title}</h3>
                <ul>
                  {c.links.map(([href, label, external]) => (
                    <li key={href}>
                      <a href={href} {...(external ? { rel: 'noopener noreferrer' } : {})}>
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="footer__legal">
            <span>&copy; 2026 Zhen. Not affiliated with TapeOut or FabX.</span>
          </div>
        </div>
      </div>
    </footer>
  )
}

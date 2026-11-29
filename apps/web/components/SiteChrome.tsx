import { i18n } from '@/lib/i18n'
import { repoPublic, siteLink, X_HANDLE, X_URL } from '@/lib/hosts'
import { LangSwitch } from './LangSwitch'

export const MAIN = ['Check a circuit', '检查电路'] as const

export function Arrow() {
  return (
    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
      <path className="m-arrow__stem" d="M1 6h8" />
      <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  )
}

export function Logo({ href }: { href: string }) {
  return (
    <a className="nav__logo" href={href}>
      <span className="mark" data-mark="arc" aria-hidden="true" />
      Zhen
    </a>
  )
}

const LINKS: readonly (readonly [string, string, string, boolean?])[] = [
  ['/#cases', 'Cases', '案例'],
  ['/docs', 'Docs', '文档'],
  ['/security', 'Security', '风控'],
  ['https://github.com/bunnyyxtan/zhen', 'GitHub', 'GitHub', true],
]

export async function Nav() {
  const { lang, t, l, here } = await i18n()
  const to = (href: string): string => siteLink(lang, href)
  return (
    <header className="nav nav--centre">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">
          {t('Skip to content', '跳到正文')}
        </a>
        <Logo href={l('/')} />
        <nav className="nav__links" aria-label={t('Main', '主导航')}>
          {LINKS.filter(([href]) => repoPublic() || !href.includes('github.com')).map(([href, en, zh, external]) => (
            <div key={href} className="nav__item">
              <a className="nav__link" href={external ? href : to(href)} {...(external ? { rel: 'noopener noreferrer' } : {})}>
                {t(en, zh)}
              </a>
            </div>
          ))}
        </nav>
        <div className="nav__actions">
          <LangSwitch lang={lang} here={here} className="nav__link" />
          <a className="btn btn--primary" href={to('/app')}>
            {t('Open app', '打开应用')}
          </a>
        </div>
        <button className="nav__toggle" type="button" aria-expanded="false" aria-label={t('Menu', '菜单')}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  )
}

type Words = readonly [string, string]

const COLUMNS: readonly { title: Words; links: readonly (readonly [string, Words, boolean?])[] }[] = [
  {
    title: ['Product', '产品'],
    links: [
      ['/app', ['Open the app', '打开应用']],
      ['/check', ['Check a circuit', '检查电路']],
      ['/processors', ['Processors', '处理器']],
      ['/pod', ['PoD tasks', 'PoD 任务']],
      ['/watch', ['Watchlist', '关注提醒']],
      ['/usage', ['Usage & proof', '用量证明']],
      ['/pricing', ['Pricing', '价格']],
    ],
  },
  {
    title: ['Docs', '开发文档'],
    links: [
      ['/docs', ['Overview', '文档总览']],
      ['/docs/checks', ['Finding codes', '结果代码']],
      ['/docs/api', ['HTTP API', 'HTTP 接口']],
      ['/docs/badges', ['On-chain badges', '链上徽章']],
    ],
  },
  {
    title: ['Trust & Legal', '风控与条款'],
    links: [
      ['/security', ['Security', '合约与风控']],
      ['/status', ['Live status', '运行状态']],
      ['/terms', ['Terms of use', '使用条款']],
      ['/privacy', ['Privacy policy', '隐私说明']],
      ['/legal', ['Legal & licenses', '法律与开源']],
    ],
  },
  {
    title: ['Sources', '数据来源'],
    links: [
      ['https://github.com/bunnyyxtan/zhen', ['GitHub (MIT)', 'GitHub 开源仓库'], true],
      ['https://web3.okx.com/explorer/x-layer/address/0x1f09daefa827f02cbb40967cc91b259763760761', ['TapeOut factory', 'TapeOut 工厂合约'], true],
      ['https://fabx.tech', ['FabX PoD', 'FabX PoD'], true],
      [X_URL, [`X (${X_HANDLE})`, `X（${X_HANDLE}）`], true],
      ['https://web3.okx.com/xlayer/build-x-series', ['TapeOut Accelerate', 'TapeOut Accelerate'], true],
    ],
  },
]

/** Site footer. The landing page adds the closing call to action above the links; app pages show the links only. */
export async function Footer({ closing = false }: { closing?: boolean }) {
  const { lang, t, l } = await i18n()
  const to = (href: string): string => siteLink(lang, href)
  return (
    <footer className={closing ? 'footer closing footer--statement' : 'footer footer--slim'} id="contact" aria-labelledby={closing ? 'close-h' : undefined}>
      <div className="wrap">
        {closing ? (
          <div className="closing__cta close--word">
            <div className="section-head--split">
              <div>
                <h2 id="close-h">{t('Check a circuit before you pay', '付款前，先检查电路')}</h2>
                <p className="t-lead">{t('Free, with no wallet and no sign-up.', '免费，不用连接钱包，也不用注册。')}</p>
              </div>
              <a className="btn btn--primary" href={to('/check')}>
                {t(...MAIN)}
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
              <Logo href={l('/')} />
              <p className="footer__lede">{t('Provenance and risk checks for TapeOut circuits on X Layer.', 'X Layer 上 TapeOut 电路的链上溯源与风险检查。')}</p>
            </div>
            {COLUMNS.map((c) => (
              <div key={c.title[0]} className="span-2 footer__col">
                <h3>{t(...c.title)}</h3>
                <ul>
                  {c.links.filter(([href]) => repoPublic() || !href.includes('github.com')).map(([href, label, external]) => (
                    <li key={href}>
                      <a href={external ? href : to(href)} {...(external ? { rel: 'noopener noreferrer' } : {})}>
                        {t(...label)}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="footer__legal">
            <span>&copy; 2026 Zhen. {t('Not affiliated with TapeOut or FabX.', '与 TapeOut 和 FabX 无关联。')}</span>
          </div>
        </div>
      </div>
    </footer>
  )
}

import type { ReactNode } from 'react'
import { KitScripts } from '@/components/KitScripts'
import { Footer, Nav } from '@/components/SiteChrome'
import { i18n } from '@/lib/i18n'

export type DocPath = '/docs' | '/docs/checks' | '/docs/api' | '/docs/badges'

interface DocNavItem {
  readonly href: DocPath
  readonly label: readonly [string, string]
}

const DOC_ITEMS: readonly DocNavItem[] = [
  { href: '/docs', label: ['Overview', '总览与快速开始'] },
  { href: '/docs/checks', label: ['Checks & finding codes', '检查机制与代码'] },
  { href: '/docs/api', label: ['HTTP API', 'HTTP 接口文档'] },
  { href: '/docs/badges', label: ['On-chain badges', '链上徽章与合约'] },
]

export interface DocMeta {
  readonly label: string
  readonly value: ReactNode
}

export interface DocTocItem {
  readonly id: string
  readonly label: string
}

interface DocPageProps {
  readonly current: DocPath
  readonly title: string
  readonly lead: string
  readonly meta: readonly DocMeta[]
  readonly toc: readonly DocTocItem[]
  readonly children: ReactNode
}

/** Multi-page documentation shell for /docs, /docs/checks, /docs/api, and /docs/badges. */
export async function DocPage({ current, title, lead, meta, toc, children }: DocPageProps) {
  const { t, l } = await i18n()
  const idx = DOC_ITEMS.findIndex((i) => i.href === current)
  const prev = idx > 0 ? DOC_ITEMS[idx - 1] : undefined
  const next = idx >= 0 && idx < DOC_ITEMS.length - 1 ? DOC_ITEMS[idx + 1] : undefined

  return (
    <>
      <Nav />
      <main id="top" className="vp">
        <header className="doc-head">
          <div className="wrap doc-head__inner">
            <nav className="vp__crumbs" aria-label={t('Breadcrumb', '位置')}>
              <ol>
                <li>
                  <a href={l('/')}>Zhen</a>
                </li>
                <li>
                  <a href={l('/docs')}>{t('Docs', '文档')}</a>
                </li>
                <li>
                  <span aria-current="page">{title}</span>
                </li>
              </ol>
            </nav>
            <p className="doc-head__eyebrow">{t('Documentation', '开发文档')}</p>
            <h1>{title}</h1>
            <p className="doc-head__lead">{lead}</p>
            {meta.length > 0 ? (
              <div className="doc-meta">
                {meta.map((m) => (
                  <div key={m.label} className="doc-meta__item">
                    <span className="doc-meta__label">{m.label}</span>
                    <span className="doc-meta__value">{m.value}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </header>

        <div className="doc-body">
          <div className="wrap doc-grid">
            <aside className="doc-rail" aria-label={t('Documentation navigation', '文档导航')}>
              <div className="doc-rail__group">
                <p className="doc-rail__h">{t('Documentation', '文档目录')}</p>
                <ul className="doc-nav">
                  {DOC_ITEMS.map((item) => (
                    <li key={item.href}>
                      <a href={l(item.href)} aria-current={item.href === current ? 'page' : undefined}>
                        {t(...item.label)}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
              {toc.length > 0 ? (
                <>
                  <div className="doc-rail__group doc-rail__group--toc">
                    <p className="doc-rail__h">{t('On this page', '本页小节')}</p>
                    <ol className="doc-toc">
                      {toc.map((entry, i) => (
                        <li key={entry.id}>
                          <a href={`#${entry.id}`}>
                            <span>{String(i + 1).padStart(2, '0')}</span>
                            <span>{entry.label}</span>
                          </a>
                        </li>
                      ))}
                    </ol>
                  </div>
                  <details className="doc-mobile-toc">
                    <summary>{t('On this page', '本页小节')}</summary>
                    <ol>
                      {toc.map((entry, i) => (
                        <li key={entry.id}>
                          <a href={`#${entry.id}`}>
                            <span>{String(i + 1).padStart(2, '0')}</span>
                            <span>{entry.label}</span>
                          </a>
                        </li>
                      ))}
                    </ol>
                  </details>
                </>
              ) : null}
            </aside>

            <article className="doc-sheet">
              {children}
              <nav className="doc-pager" aria-label={t('Documentation pages', '文档翻页')}>
                {prev ? (
                  <a href={l(prev.href)}>
                    <span>{t('Previous', '上一页')}</span>
                    <b>{t(...prev.label)}</b>
                  </a>
                ) : (
                  <span />
                )}
                {next ? (
                  <a className="doc-pager__next" href={l(next.href)}>
                    <span>{t('Next', '下一页')}</span>
                    <b>{t(...next.label)}</b>
                  </a>
                ) : null}
              </nav>
            </article>
          </div>
        </div>
      </main>
      <Footer />
      <KitScripts />
    </>
  )
}

interface StandalonePageProps {
  readonly eyebrow: string
  readonly title: string
  readonly lead: string
  readonly meta: readonly DocMeta[]
  readonly children: ReactNode
}

/** Standalone full-width protocol page (/security, /status) with no sidebar or pager. */
export async function ProtocolStandalonePage({ eyebrow, title, lead, meta, children }: StandalonePageProps) {
  const { t, l } = await i18n()
  return (
    <>
      <Nav />
      <main id="top" className="vp">
        <header className="doc-head">
          <div className="wrap doc-head__inner">
            <nav className="vp__crumbs" aria-label={t('Breadcrumb', '位置')}>
              <ol>
                <li>
                  <a href={l('/')}>Zhen</a>
                </li>
                <li>
                  <span aria-current="page">{title}</span>
                </li>
              </ol>
            </nav>
            <p className="doc-head__eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            <p className="doc-head__lead">{lead}</p>
            {meta.length > 0 ? (
              <div className="doc-meta">
                {meta.map((m) => (
                  <div key={m.label} className="doc-meta__item">
                    <span className="doc-meta__label">{m.label}</span>
                    <span className="doc-meta__value">{m.value}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </header>

        <div className="sp-body">
          <div className="wrap sp-stack">{children}</div>
        </div>
      </main>
      <Footer />
      <KitScripts />
    </>
  )
}

/** Standalone centered single-column editorial page (/terms, /privacy, /legal). */
export async function LegalStandalonePage({ eyebrow, title, lead, meta, children }: StandalonePageProps) {
  const { t, l } = await i18n()
  return (
    <>
      <Nav />
      <main id="top" className="vp">
        <header className="legal-head">
          <div className="legal-wrap doc-head__inner">
            <nav className="vp__crumbs" aria-label={t('Breadcrumb', '位置')}>
              <ol>
                <li>
                  <a href={l('/')}>Zhen</a>
                </li>
                <li>
                  <span aria-current="page">{title}</span>
                </li>
              </ol>
            </nav>
            <p className="doc-head__eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            <p className="doc-head__lead">{lead}</p>
            {meta.length > 0 ? (
              <div className="doc-meta">
                {meta.map((m) => (
                  <div key={m.label} className="doc-meta__item">
                    <span className="doc-meta__label">{m.label}</span>
                    <span className="doc-meta__value">{m.value}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </header>

        <div className="legal-body">
          <div className="legal-wrap">
            <article className="legal-sheet">{children}</article>
          </div>
        </div>
      </main>
      <Footer />
      <KitScripts />
    </>
  )
}

export function DocSection({ id, num, title, children }: { readonly id: string; readonly num: string; readonly title: string; readonly children: ReactNode }) {
  return (
    <section id={id} className="doc-sec" aria-labelledby={`${id}-h`}>
      <div className="doc-sec__h">
        <span className="doc-sec__n">{num}</span>
        <h2 id={`${id}-h`}>{title}</h2>
      </div>
      {children}
    </section>
  )
}

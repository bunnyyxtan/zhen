import 'server-only'
import { headers } from 'next/headers'
import { localize, pick } from './lang'
import type { Lang, T } from './lang'

export interface I18n {
  readonly lang: Lang
  readonly t: T
  /** A site path in this page's language. */
  readonly l: (href: string) => string
  /** This page's path and query without the language prefix, for the language switch. */
  readonly here: string
}

/** The request's language, set by proxy.ts from the URL (/zh/… is Chinese). */
export async function i18n(): Promise<I18n> {
  const h = await headers()
  const lang: Lang = h.get('x-zhen-lang') === 'zh' ? 'zh' : 'en'
  // One leading slash only: /zh//example.com must not become a link to another site.
  const here = `/${(h.get('x-zhen-path') ?? '/').replace(/^\/+/, '')}`
  return { lang, t: pick(lang), l: (href) => localize(lang, href), here }
}

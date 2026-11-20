// Language helpers that work on the server and in the browser. English pages live at /…, Chinese pages at /zh/…;
// proxy.ts rewrites /zh/… to the same routes and passes the language on in a request header (see lib/i18n.ts).

export type Lang = 'en' | 'zh'

/** Picks the string for the page's language: t('Overview', '概览'). */
export type T = (en: string, zh: string) => string

export const pick =
  (lang: Lang): T =>
  (en, zh) =>
    lang === 'zh' ? zh : en

/** A site path in the given language. External links, the API and in-page anchors are left alone. */
export function localize(lang: Lang, href: string): string {
  if (lang !== 'zh' || !href.startsWith('/') || href.startsWith('//') || href.startsWith('/api/')) return href
  if (href === '/' || href.startsWith('/#') || href.startsWith('/?')) return `/zh${href.slice(1)}`
  return `/zh${href}`
}

/** The path without its language prefix, so the sidebar can match it. */
export const unprefix = (path: string): string => (path === '/zh' ? '/' : path.startsWith('/zh/') ? path.slice(3) : path)

/** The value for <html lang>. */
export const htmlLang = (lang: Lang): string => (lang === 'zh' ? 'zh-CN' : 'en')

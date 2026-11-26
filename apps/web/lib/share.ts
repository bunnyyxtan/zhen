import type { Metadata } from 'next'
import { localize } from './lang'
import type { Lang } from './lang'

/** The site's origin: ZHEN_SITE_URL, else Vercel's production domain, else local dev. */
export function siteOrigin(): URL {
  return new URL(
    process.env.ZHEN_SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3300'),
  )
}

/** Normalized site origin without trailing slash so `${siteBaseUrl()}/api/...` never emits double slashes. */
export function siteBaseUrl(): string {
  return siteOrigin().origin
}

/** Link-preview fields every page shares. A page's openGraph replaces the layout's, so each page spreads this in. */
export const SHARE = {
  type: 'website',
  siteName: 'Zhen',
  images: [{ url: '/share.jpg', width: 1440, height: 900, alt: 'The Zhen checker showing a copied TapeOut circuit' }],
} satisfies Metadata['openGraph']

/** Title, description, link preview and the other language's address for one page; `path` has no /zh prefix. */
export function pageMeta(title: string, description: string, path: string, lang: Lang): Metadata {
  const canonical = localize(lang, path)
  return {
    title: `${title} · Zhen`,
    description,
    alternates: { canonical, languages: { en: path, 'zh-CN': localize('zh', path) } },
    openGraph: { ...SHARE, title, description, url: canonical, locale: lang === 'zh' ? 'zh_CN' : 'en_US' },
  }
}

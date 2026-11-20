import type { Metadata } from 'next'

/** Link-preview fields every page shares. A page's openGraph replaces the layout's, so each page spreads this in. */
export const SHARE = {
  type: 'website',
  siteName: 'Zhen',
  images: [{ url: '/share.jpg', width: 1440, height: 900, alt: 'The Zhen checker showing a copied TapeOut circuit' }],
} satisfies Metadata['openGraph']

/** Title, description and link preview for one page. */
export function pageMeta(title: string, description: string, canonical: string): Metadata {
  return {
    title: `${title} · Zhen`,
    description,
    alternates: { canonical },
    openGraph: { ...SHARE, title, description, url: canonical },
  }
}

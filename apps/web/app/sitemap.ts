import type { MetadataRoute } from 'next'
import { heatField } from '@/lib/explore'
import { localize } from '@/lib/lang'
import { pathFor } from '@/lib/public-verdict'
import { siteOrigin } from '@/lib/share'

/** The main pages and every processor's verdict, each with its Chinese twin. Circuits are reached from their processor. */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin()
  const at = (path: string): string => new URL(path, origin).toString()
  const paths = [
    '/',
    '/app',
    '/processors',
    '/pod',
    '/badges',
    '/watch',
    '/usage',
    '/check',
    '/docs',
    '/docs/checks',
    '/docs/api',
    '/docs/badges',
    '/security',
    '/status',
    '/terms',
    '/privacy',
    '/legal',
    '/openapi.json',
    '/llms.txt',
    ...heatField().map((c) => pathFor({ kind: 'processor', address: c.address })),
  ]
  return paths.map((path) => ({ url: at(path), alternates: { languages: { en: at(path), 'zh-CN': at(localize('zh', path)) } } }))
}

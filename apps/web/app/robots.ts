import type { MetadataRoute } from 'next'
import { siteOrigin } from '@/lib/share'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/v1/check', '/api/v1/watch', '/api/v1/badge/svg', '/openapi.json', '/llms.txt', '/.well-known/agent.json'],
        disallow: ['/api/v1/badge/sign'],
        // Honoured by Bing, Yandex and most polite crawlers; Google ignores it. A circuit page on a cold cache is a function run.
        crawlDelay: 10,
      },
      {
        // SEO and bulk-scrape crawlers add load and no readers: keep them off the per-circuit and per-address pages.
        userAgent: ['AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'PetalBot', 'Bytespider', 'DataForSeoBot', 'BLEXBot', 'serpstatbot'],
        disallow: ['/c/', '/n/', '/a/', '/processors/', '/zh/c/', '/zh/n/', '/zh/a/', '/zh/processors/'],
        crawlDelay: 60,
      },
      {
        // AI crawlers are welcome (see llms.txt) but should not walk every circuit page at full speed.
        userAgent: ['GPTBot', 'ClaudeBot', 'CCBot', 'Amazonbot', 'meta-externalagent', 'Applebot-Extended', 'PerplexityBot'],
        crawlDelay: 30,
      },
    ],
    sitemap: new URL('/sitemap.xml', siteOrigin()).toString(),
  }
}

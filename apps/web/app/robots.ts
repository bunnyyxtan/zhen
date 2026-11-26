import type { MetadataRoute } from 'next'
import { siteOrigin } from '@/lib/share'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/api/v1/check', '/api/v1/watch', '/api/v1/badge/svg', '/openapi.json', '/llms.txt', '/.well-known/agent.json'],
      disallow: ['/api/v1/badge/sign'],
    },
    sitemap: new URL('/sitemap.xml', siteOrigin()).toString(),
  }
}

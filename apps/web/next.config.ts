import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'

const config: NextConfig = {
  // The indexer uses node:sqlite; keep it out of the server bundle so Node loads it natively.
  // The dev badge sits over the footer links on a phone and skews the design checks.
  devIndicators: false,
  // A self-contained server folder (.next/standalone) for the container image: only the files the server uses.
  output: 'standalone',
  serverExternalPackages: ['@zhen/indexer'],
  // Processors moved from /p to /processors; links already shared keep working.
  async redirects() {
    return [
      { source: '/p', destination: '/processors', permanent: true },
      { source: '/p/:path*', destination: '/processors/:path*', permanent: true },
      { source: '/zh/p', destination: '/zh/processors', permanent: true },
      { source: '/zh/p/:path*', destination: '/zh/processors/:path*', permanent: true },
    ]
  },
  // Trace from the monorepo root so the indexer and core packages are bundled with each route.
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  // Every route that reads the index snapshot needs it in its serverless bundle.
  // The indexer is loaded at runtime (serverExternalPackages), so its workspace packages and their one dependency are
  // listed explicitly instead of trusting the tracer to follow workspace links.
  outputFileTracingIncludes: {
    '/**': [
      './data/zhen.db',
      './data/anchors.json',
      './data/stats.json',
      '../../node_modules/@zhen/indexer/**',
      '../../node_modules/@zhen/core/**',
      '../../packages/indexer/package.json',
      '../../packages/indexer/dist/**',
      '../../packages/core/package.json',
      '../../packages/core/dist/**',
      '../../node_modules/@noble/hashes/**',
    ],
  },
}

export default config

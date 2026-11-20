import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'

const config: NextConfig = {
  // The indexer uses node:sqlite; keep it out of the server bundle so Node loads it natively.
  // The dev badge sits over the footer links on a phone and skews the design checks.
  devIndicators: false,
  serverExternalPackages: ['@zhen/indexer'],
  // Trace from the monorepo root so the indexer and core packages are bundled with each route.
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  // Every route that reads the index snapshot needs it in its serverless bundle.
  // The indexer is loaded at runtime (serverExternalPackages), so its workspace packages and their one dependency are
  // listed explicitly instead of trusting the tracer to follow workspace links.
  outputFileTracingIncludes: {
    '/**': [
      './data/zhen.db',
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

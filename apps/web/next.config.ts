import type { NextConfig } from 'next'

const config: NextConfig = {
  // The indexer uses node:sqlite; keep it out of the server bundle so Node loads it natively.
  // The dev badge sits over the footer links on a phone and skews the design checks.
  devIndicators: false,
  serverExternalPackages: ['@zhen/indexer'],
  outputFileTracingIncludes: { '/api/v1/check': ['./data/zhen.db'] },
}

export default config

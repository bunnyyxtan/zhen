import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { countOnChainBadges, listBadges } from './badges-list'
import { PRICING, USDT0_ASSETS } from './pricing'
import type { X402Network } from './pricing'
import { readFee } from './registry'
import { hasRedis, redisCmd, redisPipeline } from './upstash'

export type UsageKind = 'check' | 'deep-check'

export interface PaidCallRecord {
  readonly kind: UsageKind
  readonly txHash: string
  readonly network: X402Network
  readonly amountUsd: string
  readonly payer: string
  readonly target: string
  readonly timestamp: string
}

export interface UsageSummary {
  readonly paidChecks: number
  readonly paidDeepChecks: number
  readonly totalUsdt0: string
  readonly badgesRecorded: number
  readonly freeBadgesCap: number
  readonly badgeFeeOkb: string
  readonly recentPayments: readonly PaidCallRecord[]
  readonly badges: Awaited<ReturnType<typeof listBadges>>
}

const REDIS_LEDGER_KEY = 'zhen:usage:ledger'
const REDIS_TXS_KEY = 'zhen:usage:txs'

function useRedisLedger(): boolean {
  return !process.env.ZHEN_USAGE_FILE?.trim() && process.env.ZHEN_USAGE_DISABLE_REDIS !== '1' && hasRedis()
}

function ledgerPath(): string {
  return process.env.ZHEN_USAGE_FILE ?? join(process.cwd(), 'data', 'usage-ledger.json')
}

function readLocalLedger(): PaidCallRecord[] {
  try {
    const p = ledgerPath()
    if (!existsSync(p)) return []
    const parsed = JSON.parse(readFileSync(p, 'utf8'))
    return Array.isArray(parsed) ? (parsed as PaidCallRecord[]) : []
  } catch {
    return []
  }
}

async function readLedger(): Promise<PaidCallRecord[]> {
  if (useRedisLedger()) {
    const raw = await redisCmd<string[]>('LRANGE', REDIS_LEDGER_KEY, 0, 199)
    if (Array.isArray(raw)) {
      const out: PaidCallRecord[] = []
      for (const item of raw) {
        try {
          out.push(JSON.parse(item) as PaidCallRecord)
        } catch {
          // Ignore malformed entry.
        }
      }
      return out
    }
  }
  return readLocalLedger()
}

export async function recordPaidCall(entry: PaidCallRecord): Promise<void> {
  if (entry.network !== 'eip155:196') return
  if (useRedisLedger()) {
    if (entry.txHash) {
      const added = await redisCmd<number>('SADD', REDIS_TXS_KEY, entry.txHash.toLowerCase())
      if (added === 0) return
    }
    await redisPipeline([
      ['LPUSH', REDIS_LEDGER_KEY, JSON.stringify(entry)],
      ['LTRIM', REDIS_LEDGER_KEY, 0, 199],
    ])
    return
  }

  const existing = readLocalLedger()
  if (entry.txHash && existing.some((x) => x.txHash.toLowerCase() === entry.txHash.toLowerCase())) return
  const next = [entry, ...existing].slice(0, 200)
  try {
    const p = ledgerPath()
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, JSON.stringify(next, null, 2))
  } catch {
    // Ignore read-only serverless FS writes.
  }
}

export function explorerTxUrl(txHash: string): string {
  return `${USDT0_ASSETS['eip155:196'].explorerTxBase}${txHash}`
}

export async function getUsageSummary(): Promise<UsageSummary> {
  const [records, badges, badgesRecorded, fee] = await Promise.all([
    readLedger(),
    listBadges(),
    countOnChainBadges(),
    readFee(),
  ])
  const live = records.filter((r) => r.network === 'eip155:196')
  const paidChecks = live.filter((r) => r.kind === 'check').length
  const paidDeepChecks = live.filter((r) => r.kind === 'deep-check').length
  const totalMicro = live.reduce((sum, r) => sum + Math.round(Number(r.amountUsd) * 1_000_000), 0)
  return {
    paidChecks,
    paidDeepChecks,
    totalUsdt0: (totalMicro / 1_000_000).toFixed(3),
    badgesRecorded,
    freeBadgesCap: PRICING.freeBadgesCap,
    badgeFeeOkb: fee ?? '0',
    recentPayments: live.slice(0, 50),
    badges,
  }
}

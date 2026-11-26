import { PRICING } from './pricing'
import { hasRedis, redisCmd, redisPipeline } from './upstash'

export interface QuotaStatus {
  readonly limit: number
  readonly remaining: number
  readonly resetAt: number
  readonly allowed: boolean
}

const buckets = new Map<string, { day: string; count: number }>()
const MAX_BUCKETS = 20_000

function utcDayAndReset(nowMs: number): { day: string; resetAt: number } {
  const d = new Date(nowMs)
  const day = d.toISOString().slice(0, 10)
  const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)
  return { day, resetAt: Math.floor(nextMidnight / 1000) }
}

/** Identifies caller by declared 0x wallet header when valid, otherwise client IP. */
export function quotaSubjectKey(req: Request): string {
  const wallet = req.headers.get('x-wallet-address')?.trim().toLowerCase()
  if (wallet && /^0x[0-9a-f]{40}$/.test(wallet)) return `w:${wallet}`
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  return `ip:${ip}`
}

/** Peek remaining free checks without incrementing (used when payment header is already present). */
export async function peekFreeQuota(req: Request, nowMs = Date.now()): Promise<QuotaStatus> {
  const limit = PRICING.freeDailyChecks
  const { day, resetAt } = utcDayAndReset(nowMs)
  const key = quotaSubjectKey(req)

  if (hasRedis()) {
    const raw = await redisCmd<string | number | null>('GET', `zhen:quota:${day}:${key}`)
    const used = raw !== null ? Math.max(0, Number(raw) || 0) : 0
    const remaining = Math.max(0, limit - used)
    return { limit, remaining, resetAt, allowed: remaining > 0 }
  }

  const cur = buckets.get(key)
  const used = cur && cur.day === day ? cur.count : 0
  const remaining = Math.max(0, limit - used)
  return { limit, remaining, resetAt, allowed: remaining > 0 }
}

/** Consumes 1 free check if remaining > 0; returns allowed=false when exhausted. */
export async function consumeFreeQuota(req: Request, nowMs = Date.now()): Promise<QuotaStatus> {
  const limit = PRICING.freeDailyChecks
  const { day, resetAt } = utcDayAndReset(nowMs)
  const key = quotaSubjectKey(req)

  if (hasRedis()) {
    const redisKey = `zhen:quota:${day}:${key}`
    const res = await redisPipeline([
      ['INCR', redisKey],
      ['EXPIRE', redisKey, 90_000, 'NX'],
    ])
    if (res && res[0] && res[0].result !== undefined) {
      const used = Number(res[0].result) || 0
      if (used > limit) {
        return { limit, remaining: 0, resetAt, allowed: false }
      }
      return { limit, remaining: Math.max(0, limit - used), resetAt, allowed: true }
    }
  }

  if (buckets.size > MAX_BUCKETS) buckets.clear()
  const cur = buckets.get(key)
  const used = cur && cur.day === day ? cur.count : 0
  if (used >= limit) {
    return { limit, remaining: 0, resetAt, allowed: false }
  }
  const next = used + 1
  buckets.set(key, { day, count: next })
  return { limit, remaining: Math.max(0, limit - next), resetAt, allowed: true }
}

export function quotaHeaders(q: QuotaStatus): Record<string, string> {
  return {
    'x-zhen-free-limit': String(q.limit),
    'x-zhen-free-remaining': String(q.remaining),
    'x-zhen-free-reset': String(q.resetAt),
  }
}

export function resetFreeQuotaForTests(): void {
  buckets.clear()
}

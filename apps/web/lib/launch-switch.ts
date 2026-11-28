import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export type SwitchSource = 'edge-config' | 'runtime-file' | 'env'

export interface LaunchSwitchState {
  readonly paymentsEnabled: boolean
  readonly source: SwitchSource
  readonly updatedAt: string | null
}

const CACHE_TTL_MS = 10_000
let cached: { at: number; state: LaunchSwitchState } | undefined

function runtimeFilePath(): string {
  return process.env.ZHEN_SWITCH_FILE ?? join(process.cwd(), 'data', 'runtime-switch.json')
}

function readRuntimeFile(): { paymentsEnabled: boolean; updatedAt: string | null } | undefined {
  try {
    const p = runtimeFilePath()
    if (!existsSync(p)) return undefined
    const parsed = JSON.parse(readFileSync(p, 'utf8')) as { paymentsEnabled?: unknown; updatedAt?: unknown }
    if (typeof parsed.paymentsEnabled !== 'boolean') return undefined
    return { paymentsEnabled: parsed.paymentsEnabled, updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null }
  } catch {
    return undefined
  }
}

function edgeConfigIdFromUrl(edgeUrl: string): string | null {
  try {
    const u = new URL(edgeUrl)
    const parts = u.pathname.split('/').filter(Boolean)
    return parts[0] ?? null
  } catch {
    return null
  }
}

/**
 * Resolves the zero-redeploy Launch Switch:
 * 1. Vercel Edge Config (`EDGE_CONFIG`, key `zhenPaymentsEnabled`) - primary production source
 * 2. Local runtime override file (`data/runtime-switch.json`) - local dev/test override when Edge Config is absent
 * 3. Environment fallback (`ZHEN_PAYMENTS_ENABLED === 'true'`, defaults to false = Free during launch)
 */
export async function getLaunchSwitch(): Promise<LaunchSwitchState> {
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.state

  const edgeUrl = process.env.EDGE_CONFIG
  if (edgeUrl && edgeUrl.startsWith('https://')) {
    try {
      const u = new URL(edgeUrl)
      const res = await fetch(`${u.origin}${u.pathname}/item/zhenPaymentsEnabled${u.search}`, {
        signal: AbortSignal.timeout(1500),
      })
      if (res.ok) {
        const val: unknown = await res.json()
        if (typeof val === 'boolean') {
          const state: LaunchSwitchState = { paymentsEnabled: val, source: 'edge-config', updatedAt: null }
          cached = { at: Date.now(), state }
          return state
        }
      }
    } catch {
      // Fall through cleanly to env fallback if Edge Config item is missing or unreachable.
    }
  } else {
    const fileState = readRuntimeFile()
    if (fileState) {
      const state: LaunchSwitchState = { paymentsEnabled: fileState.paymentsEnabled, source: 'runtime-file', updatedAt: fileState.updatedAt }
      cached = { at: Date.now(), state }
      return state
    }
  }

  const state: LaunchSwitchState = {
    paymentsEnabled: process.env.ZHEN_PAYMENTS_ENABLED === 'true',
    source: 'env',
    updatedAt: null,
  }
  cached = { at: Date.now(), state }
  return state
}

/** Deep checks are paid when the global switch is on, or when ZHEN_DEEP_CHECK_PAID=true (deep-check only; /check and the site stay free). */
export function deepCheckPaid(sw: LaunchSwitchState): boolean {
  return sw.paymentsEnabled || process.env.ZHEN_DEEP_CHECK_PAID === 'true'
}

/** Updates the runtime launch switch immediately without restarting or redeploying. */
export async function setLaunchSwitch(enabled: boolean): Promise<LaunchSwitchState> {
  const updatedAt = new Date().toISOString()

  const edgeUrl = process.env.EDGE_CONFIG
  const vercelToken = process.env.VERCEL_API_TOKEN?.trim()
  const edgeId = edgeUrl ? edgeConfigIdFromUrl(edgeUrl) : null
  if (edgeId && vercelToken) {
    const teamQuery = process.env.VERCEL_TEAM_ID?.trim()
      ? `?teamId=${encodeURIComponent(process.env.VERCEL_TEAM_ID.trim())}`
      : ''
    const res = await fetch(`https://api.vercel.com/v1/edge-config/${edgeId}/items${teamQuery}`, {
      method: 'PATCH',
      headers: {
        authorization: `Bearer ${vercelToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        items: [{ operation: 'upsert', key: 'zhenPaymentsEnabled', value: enabled }],
      }),
      signal: AbortSignal.timeout(4000),
    })
    if (res.ok) {
      const state: LaunchSwitchState = { paymentsEnabled: enabled, source: 'edge-config', updatedAt }
      cached = { at: Date.now(), state }
      return state
    }
  }

  const p = runtimeFilePath()
  try {
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, JSON.stringify({ paymentsEnabled: enabled, updatedAt }, null, 2))
  } catch {
    // Serverless filesystems are read-only; Edge Config + VERCEL_API_TOKEN handles remote updates.
  }
  const state: LaunchSwitchState = { paymentsEnabled: enabled, source: 'runtime-file', updatedAt }
  cached = { at: Date.now(), state }
  return state
}

export function clearLaunchSwitchCache(): void {
  cached = undefined
}

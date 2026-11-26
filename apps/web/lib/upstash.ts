import 'server-only'

function redisConfig(): { url: string; token: string } | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL)?.trim()
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN)?.trim()
  if (!url || !token || !url.startsWith('https://')) return null
  return { url: url.replace(/\/+$/, ''), token }
}

export function hasRedis(): boolean {
  return redisConfig() !== null
}

export async function redisCmd<T = unknown>(...args: (string | number)[]): Promise<T | null> {
  const cfg = redisConfig()
  if (!cfg) return null
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${cfg.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(2000),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { result?: T; error?: string }
    if (body.error) return null
    return body.result ?? null
  } catch {
    return null
  }
}

export async function redisPipeline(cmds: (string | number)[][]): Promise<{ result?: unknown; error?: string }[] | null> {
  const cfg = redisConfig()
  if (!cfg) return null
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${cfg.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(cmds),
      signal: AbortSignal.timeout(2000),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { result?: unknown; error?: string }[]
    return Array.isArray(body) ? body : null
  } catch {
    return null
  }
}

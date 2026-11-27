import { NextResponse } from 'next/server'
import {
  MAX_WEBHOOKS_PER_ADDRESS,
  checkRateLimit,
  createWebhookSub,
  deleteWebhookSub,
  getWebhookLogs,
  getWebhookSub,
  listWebhooksByAddress,
  sha256Hex,
  timingSafeTokenEqual,
} from '@/lib/alert-store'
import { badgeConfig } from '@/lib/badge-signer'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { PRICING } from '@/lib/pricing'
import { evaluateWatchlist, resolveWatchTargetInput } from '@/lib/watchlist'
import { maskWebhookUrl, validateWebhookUrl } from '@/lib/webhooks'
import { seedBaselineSeenEvents } from '@/lib/alert-store'

export const runtime = 'nodejs'

const ADDRESS = /^0x[0-9a-fA-F]{40}$/

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

function bearerToken(req: Request): string | null {
  const auth = req.headers.get('authorization')
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim()
  }
  return req.headers.get('x-webhook-token')?.trim() ?? null
}

export async function GET(req: Request): Promise<NextResponse> {
  const sp = new URL(req.url).searchParams
  const id = sp.get('id')?.trim()
  const owner = sp.get('ownerAddress')?.trim()

  if (id) {
    const wh = await getWebhookSub(id)
    if (!wh) {
      return NextResponse.json({ ok: false, error: 'Webhook not found' }, { status: 404, headers: MACHINE_CORS_HEADERS })
    }
    const token = bearerToken(req)
    if (!token || !timingSafeTokenEqual(sha256Hex(token), wh.tokenHash)) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401, headers: MACHINE_CORS_HEADERS })
    }
    const deliveries = await getWebhookLogs(wh.id)
    return NextResponse.json(
      {
        ok: true,
        webhook: {
          id: wh.id,
          ownerAddress: wh.ownerAddress,
          url: wh.url,
          targets: wh.targets,
          label: wh.label ?? null,
          createdAt: wh.createdAt,
          active: wh.active,
        },
        deliveries,
      },
      { headers: MACHINE_CORS_HEADERS },
    )
  }

  if (owner && ADDRESS.test(owner)) {
    const list = await listWebhooksByAddress(owner)
    const items = await Promise.all(
      list.map(async (w) => {
        const logs = await getWebhookLogs(w.id)
        return {
          id: w.id,
          ownerAddress: w.ownerAddress,
          urlMasked: maskWebhookUrl(w.url),
          targets: w.targets,
          label: w.label ?? null,
          createdAt: w.createdAt,
          recentDeliveries: logs.slice(0, 5),
        }
      }),
    )
    return NextResponse.json(
      {
        ok: true,
        ownerAddress: owner.toLowerCase(),
        count: items.length,
        cap: MAX_WEBHOOKS_PER_ADDRESS,
        tier: `Free (${PRICING.alertsStatus})`,
        signer: badgeConfig()?.account.address ?? null,
        webhooks: items,
      },
      { headers: MACHINE_CORS_HEADERS },
    )
  }

  return NextResponse.json(
    { ok: false, error: 'Provide ?ownerAddress=0x... or ?id=wh_... with Bearer manageToken' },
    { status: 400, headers: MACHINE_CORS_HEADERS },
  )
}

export async function POST(req: Request): Promise<NextResponse> {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  if (await checkRateLimit('webhooks-create', ip, 10)) {
    return NextResponse.json({ ok: false, error: 'Rate limit exceeded' }, { status: 429, headers: MACHINE_CORS_HEADERS })
  }

  let body: { ownerAddress?: unknown; url?: unknown; targets?: unknown; label?: unknown }
  try {
    body = (await req.json()) as { ownerAddress?: unknown; url?: unknown; targets?: unknown; label?: unknown }
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }

  if (typeof body.ownerAddress !== 'string' || !ADDRESS.test(body.ownerAddress.trim())) {
    return NextResponse.json({ ok: false, error: 'ownerAddress must be a 0x-prefixed 20-byte address' }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }
  const ownerAddress = body.ownerAddress.trim().toLowerCase()

  if (typeof body.url !== 'string') {
    return NextResponse.json({ ok: false, error: 'url is required' }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }
  const urlCheck = validateWebhookUrl(body.url)
  if (!urlCheck.ok) {
    return NextResponse.json({ ok: false, error: urlCheck.error }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }

  const rawTargets = Array.isArray(body.targets)
    ? body.targets.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : []
  const resolvedTargets: string[] = []
  for (const raw of rawTargets.slice(0, 20)) {
    const r = await resolveWatchTargetInput(raw)
    if (r && !resolvedTargets.includes(r.target)) resolvedTargets.push(r.target)
  }
  if (resolvedTargets.length === 0) {
    return NextResponse.json({ ok: false, error: 'Provide at least one valid target in targets[]' }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }

  const existing = await listWebhooksByAddress(ownerAddress)
  if (existing.length >= MAX_WEBHOOKS_PER_ADDRESS) {
    return NextResponse.json(
      {
        ok: false,
        error: `Free webhook limit reached (${MAX_WEBHOOKS_PER_ADDRESS} webhooks per address). ${PRICING.alertsStatus}.`,
        cap: MAX_WEBHOOKS_PER_ADDRESS,
      },
      { status: 429, headers: MACHINE_CORS_HEADERS },
    )
  }

  const label = typeof body.label === 'string' ? body.label.trim().slice(0, 60) : undefined
  const { webhook, manageToken } = await createWebhookSub({
    ownerAddress,
    url: urlCheck.url,
    targets: resolvedTargets,
    label,
  })

  try {
    const baseline = await evaluateWatchlist(resolvedTargets)
    await seedBaselineSeenEvents(`wh:${webhook.id}`, baseline.alerts.map((a) => a.id))
  } catch {
    // Baseline seeding is best-effort.
  }

  return NextResponse.json(
    {
      ok: true,
      webhook: {
        id: webhook.id,
        ownerAddress: webhook.ownerAddress,
        url: webhook.url,
        targets: webhook.targets,
        label: webhook.label ?? null,
        createdAt: webhook.createdAt,
      },
      manageToken,
      signer: badgeConfig()?.account.address ?? null,
      signatureSpec: {
        domain: { name: 'ZhenAlertWebhook', version: '1', chainId: 196 },
        primaryType: 'AlertEvent',
        headers: ['x-zhen-signature', 'x-zhen-signer', 'x-zhen-body-hash', 'x-zhen-timestamp', 'x-zhen-event-id'],
      },
    },
    { status: 201, headers: MACHINE_CORS_HEADERS },
  )
}

export async function DELETE(req: Request): Promise<NextResponse> {
  const sp = new URL(req.url).searchParams
  const id = sp.get('id')?.trim()
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Missing ?id=' }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }
  const wh = await getWebhookSub(id)
  if (!wh) {
    return NextResponse.json({ ok: false, error: 'Webhook not found' }, { status: 404, headers: MACHINE_CORS_HEADERS })
  }
  const token = bearerToken(req)
  if (!token || !timingSafeTokenEqual(sha256Hex(token), wh.tokenHash)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401, headers: MACHINE_CORS_HEADERS })
  }
  await deleteWebhookSub(id)
  return NextResponse.json({ ok: true, deleted: id }, { headers: MACHINE_CORS_HEADERS })
}

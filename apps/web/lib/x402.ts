import 'server-only'
import { OKXFacilitatorClient } from '@okxweb3/x402-core'
import { decodePaymentResponseHeader } from '@okxweb3/x402-core/http'
import { x402HTTPResourceServer, x402ResourceServer } from '@okxweb3/x402-core/server'
import type { FacilitatorClient, RoutesConfig } from '@okxweb3/x402-core/server'
import { ExactEvmScheme } from '@okxweb3/x402-evm/exact/server'
import { NextAdapter } from '@okxweb3/x402-next'
import { NextRequest, NextResponse } from 'next/server'
import { MACHINE_CORS_HEADERS } from './cors'
import { PRICING, activeTokenAsset, payToAddress } from './pricing'
import { recordPaidCall } from './usage'
import type { UsageKind } from './usage'

export interface X402GateOptions {
  readonly kind: UsageKind
  readonly targetLabel: string
  readonly extraHeaders?: Readonly<Record<string, string>>
  readonly facilitatorOverride?: FacilitatorClient
}

interface CachedServer {
  readonly key: string
  readonly httpServer: x402HTTPResourceServer
  readonly initPromise: Promise<void>
}

const serverCache = new Map<string, CachedServer>()

function createFacilitator(override?: FacilitatorClient): FacilitatorClient | null {
  if (override) return override
  const apiKey = process.env.OKX_API_KEY?.trim()
  const secretKey = process.env.OKX_SECRET_KEY?.trim()
  const passphrase = process.env.OKX_PASSPHRASE?.trim()
  if (!apiKey || !secretKey || !passphrase) return null
  return new OKXFacilitatorClient({ apiKey, secretKey, passphrase })
}

function getHttpServer(kind: UsageKind, override?: FacilitatorClient): CachedServer | null {
  const payTo = payToAddress()
  const facilitator = createFacilitator(override)
  if (!payTo || !facilitator) return null

  const asset = activeTokenAsset()
  const amount = kind === 'deep-check' ? PRICING.deepCheckAmount : PRICING.standardCheckAmount
  const description =
    kind === 'deep-check'
      ? `Zhen signed deep provenance check ($${PRICING.deepCheckUsd} ${asset.symbol} on ${asset.name})`
      : `Zhen standard provenance check ($${PRICING.standardCheckUsd} ${asset.symbol} on ${asset.name})`

  const cacheKey = `${kind}:${asset.network}:${payTo}:${override ? 'override' : 'okx'}`
  if (!override) {
    const hit = serverCache.get(cacheKey)
    if (hit) return hit
  }

  const routes: RoutesConfig = {
    '*': {
      accepts: {
        scheme: 'exact',
        network: asset.network,
        payTo,
        price: {
          amount,
          asset: asset.address,
          extra: asset.extra,
        },
        maxTimeoutSeconds: 60,
      },
      description,
      mimeType: 'application/json',
    },
  }

  const resourceServer = new x402ResourceServer(facilitator).register(asset.network, new ExactEvmScheme())
  const httpServer = new x402HTTPResourceServer(resourceServer, routes)
  const entry: CachedServer = {
    key: cacheKey,
    httpServer,
    initPromise: httpServer.initialize().catch((e) => {
      serverCache.delete(cacheKey)
      throw e
    }),
  }
  if (!override) serverCache.set(cacheKey, entry)
  return entry
}

export function hasPaymentCredential(req: Request): boolean {
  return Boolean(req.headers.get('payment-signature') || req.headers.get('x-payment'))
}

/**
 * Enforces an OKX x402 payment challenge + verification + on-chain settlement around `buildSuccess()`.
 * Never logs or echoes any OKX credential or private key.
 */
export async function runWithX402Gate(
  req: NextRequest,
  opts: X402GateOptions,
  buildSuccess: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const entry = getHttpServer(opts.kind, opts.facilitatorOverride)
  if (!entry) {
    return NextResponse.json(
      { ok: false, error: 'x402 payments are enabled but seller credentials or ZHEN_PAY_TO are not configured' },
      { status: 503, headers: { ...MACHINE_CORS_HEADERS, ...opts.extraHeaders } },
    )
  }

  try {
    await entry.initPromise
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Payment facilitator unavailable. Try again shortly.' },
      { status: 503, headers: { ...MACHINE_CORS_HEADERS, ...opts.extraHeaders } },
    )
  }

  const adapter = new NextAdapter(req)
  const context = {
    adapter,
    path: adapter.getPath(),
    method: adapter.getMethod(),
    paymentHeader: adapter.getHeader('payment-signature') || adapter.getHeader('x-payment'),
  }

  const result = await entry.httpServer.processHTTPRequest(context)
  if (result.type === 'payment-error') {
    const body = result.response.isHtml
      ? String(result.response.body ?? '')
      : JSON.stringify(result.response.body ?? { ok: false, error: 'Payment required' })
    return new NextResponse(body, {
      status: result.response.status,
      headers: {
        ...MACHINE_CORS_HEADERS,
        ...opts.extraHeaders,
        ...result.response.headers,
      },
    })
  }

  if (result.type === 'no-payment-required') {
    return buildSuccess()
  }

  const handlerResponse = await buildSuccess()
  if (handlerResponse.status >= 400) return handlerResponse

  try {
    const responseBody = Buffer.from(await handlerResponse.clone().arrayBuffer())
    const settled = await entry.httpServer.processSettlement(
      result.paymentPayload,
      result.paymentRequirements,
      result.declaredExtensions,
      { request: context, responseBody },
    )

    if (!settled.success) {
      const { response: sr } = settled
      const body = sr.isHtml ? String(sr.body ?? '') : JSON.stringify(sr.body ?? { ok: false, error: 'Settlement failed' })
      return new NextResponse(body, {
        status: sr.status,
        headers: {
          ...MACHINE_CORS_HEADERS,
          ...opts.extraHeaders,
          ...sr.headers,
        },
      })
    }

    for (const [k, v] of Object.entries(settled.headers)) {
      handlerResponse.headers.set(k, v)
    }

    const encodedResp = settled.headers['PAYMENT-RESPONSE'] ?? settled.headers['payment-response']
    let txHash = ''
    let payer = ''
    if (encodedResp) {
      try {
        const decoded = decodePaymentResponseHeader(encodedResp)
        txHash = decoded.transaction ?? ''
        payer = decoded.payer ?? ''
      } catch {
        // Ignore malformed response header decoding; settlement already succeeded.
      }
    }

    await recordPaidCall({
      kind: opts.kind,
      txHash,
      network: activeTokenAsset().network,
      amountUsd: opts.kind === 'deep-check' ? PRICING.deepCheckUsd : PRICING.standardCheckUsd,
      payer,
      target: opts.targetLabel,
      timestamp: new Date().toISOString(),
    })

    return handlerResponse
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Payment settlement failed' },
      { status: 402, headers: { ...MACHINE_CORS_HEADERS, ...opts.extraHeaders } },
    )
  }
}

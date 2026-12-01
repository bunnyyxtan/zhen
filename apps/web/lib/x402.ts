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

/** The challenge names the resource by URL; behind the proxy `req.url` is the internal 0.0.0.0 address, so use the public host. */
class PublicUrlAdapter extends NextAdapter {
  private readonly incoming: NextRequest

  constructor(req: NextRequest) {
    super(req)
    this.incoming = req
  }

  override getUrl(): string {
    const url = new URL(this.incoming.url)
    const host = (this.incoming.headers.get('x-forwarded-host') ?? this.incoming.headers.get('host') ?? '').split(',')[0]!.trim()
    const proto = (this.incoming.headers.get('x-forwarded-proto') ?? '').split(',')[0]!.trim()
    if (!host || host.startsWith('0.0.0.0') || host.startsWith('localhost:3000')) return url.toString()
    return new URL(`${url.pathname}${url.search}`, `${proto === 'http' ? 'http' : 'https'}://${host}`).toString()
  }
}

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

/** What a client needs to pay, in the body of every 402 (the full challenge is also in the PAYMENT-REQUIRED header). */
function paymentRequiredBody(kind: UsageKind): Record<string, unknown> {
  const asset = activeTokenAsset()
  const deep = kind === 'deep-check'
  return {
    ok: false,
    error: 'Payment required',
    price: {
      usd: deep ? PRICING.deepCheckUsd : PRICING.standardCheckUsd,
      amount: deep ? PRICING.deepCheckAmount : PRICING.standardCheckAmount,
      decimals: asset.decimals,
      symbol: asset.symbol,
      asset: asset.address,
      network: asset.network,
    },
    payTo: payToAddress(),
    scheme: 'exact',
    how: 'Sign an EIP-3009 transferWithAuthorization for the amount to payTo, then repeat this request with the signed payload (base64) in the PAYMENT-SIGNATURE header.',
    docs: 'https://docs.usezhen.xyz/docs/api#x402',
  }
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

  const adapter = new PublicUrlAdapter(req)
  const context = {
    adapter,
    path: adapter.getPath(),
    method: adapter.getMethod(),
    paymentHeader: adapter.getHeader('payment-signature') || adapter.getHeader('x-payment'),
  }

  const result = await entry.httpServer.processHTTPRequest(context)
  if (result.type === 'payment-error') {
    const raw = result.response.body
    const emptyBody = !raw || (typeof raw === 'object' && Object.keys(raw as object).length === 0)
    const body = result.response.isHtml
      ? String(raw ?? '')
      : JSON.stringify(result.response.status === 402 && emptyBody ? paymentRequiredBody(opts.kind) : (raw ?? { ok: false, error: 'Payment required' }))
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

    // The facilitator's own receipt says "pending" with no amount; say what was paid in the body too.
    try {
      const json = JSON.parse(responseBody.toString('utf8')) as Record<string, unknown>
      const asset = activeTokenAsset()
      const deep = opts.kind === 'deep-check'
      const headers = new Headers(handlerResponse.headers)
      headers.delete('content-length')
      return NextResponse.json(
        {
          ...json,
          payment: {
            status: 'submitted',
            amountUsd: deep ? PRICING.deepCheckUsd : PRICING.standardCheckUsd,
            amount: deep ? PRICING.deepCheckAmount : PRICING.standardCheckAmount,
            symbol: asset.symbol,
            asset: asset.address,
            network: asset.network,
            payer: payer || null,
            txHash: txHash || null,
            explorer: txHash ? `${asset.explorerTxBase}${txHash}` : null,
          },
        },
        { status: handlerResponse.status, headers },
      )
    } catch {
      return handlerResponse
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Payment settlement failed' },
      { status: 402, headers: { ...MACHINE_CORS_HEADERS, ...opts.extraHeaders } },
    )
  }
}

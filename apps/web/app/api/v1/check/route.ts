import { NextRequest, NextResponse } from 'next/server'
import { NotIndexedError } from '@zhen/indexer'
import { anchorForVerdict } from '@/lib/anchor-chain'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { consumeFreeQuota, peekFreeQuota, quotaHeaders } from '@/lib/free-quota'
import { getLaunchSwitch } from '@/lib/launch-switch'
import { parseSubjectLive, publicCheckLive } from '@/lib/live-chain'
import { hasPaymentCredential, runWithX402Gate } from '@/lib/x402'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const sp = new URL(req.url).searchParams
  const subject = await parseSubjectLive(sp)
  if (typeof subject === 'string') {
    return NextResponse.json({ ok: false, error: subject }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }

  const sw = await getLaunchSwitch()
  const paidAttempt = hasPaymentCredential(req)
  const quota = sw.paymentsEnabled && !paidAttempt ? await consumeFreeQuota(req) : await peekFreeQuota(req)
  const extraHeaders: Record<string, string> = {
    ...(sw.paymentsEnabled ? quotaHeaders(quota) : {}),
    'x-zhen-launch-mode': sw.paymentsEnabled ? 'paid' : 'free',
  }

  const executeCheck = async (): Promise<NextResponse> => {
    try {
      const res = await publicCheckLive(subject)
      const anchored = await anchorForVerdict(res.verdict)
      return NextResponse.json(
        {
          ok: true,
          verdict: res.verdict,
          live: res.live,
          ...(anchored ? { proof: anchored.proof, anchor: anchored.anchor } : {}),
          limits: {
            chainId: 196,
            checkedAtBlock: res.verdict.checkedAtBlock,
            unseen: [
              'Designs sealed in unrevealed FabX commit-reveal commitments are not visible until revealed on-chain.',
              'Off-chain netlists and circuits on other chains are outside scope.',
            ],
          },
        },
        {
          headers: {
            ...MACHINE_CORS_HEADERS,
            ...extraHeaders,
            'x-zhen-block': String(res.verdict.checkedAtBlock),
            ...(sw.paymentsEnabled ? {} : { 'cache-control': 'public, s-maxage=300, stale-while-revalidate=3600' }),
          },
        },
      )
    } catch (e) {
      if (e instanceof NotIndexedError) {
        return NextResponse.json({ ok: false, error: e.message }, { status: 404, headers: { ...MACHINE_CORS_HEADERS, ...extraHeaders } })
      }
      console.error('check failed', e instanceof Error ? e.message : 'unknown error')
      return NextResponse.json({ ok: false, error: 'check failed' }, { status: 500, headers: { ...MACHINE_CORS_HEADERS, ...extraHeaders } })
    }
  }

  if (sw.paymentsEnabled && (!quota.allowed || paidAttempt)) {
    const label = sp.get('name') ?? sp.get('processor') ?? sp.get('netlistId') ?? 'subject'
    return runWithX402Gate(req, { kind: 'check', targetLabel: label, extraHeaders }, executeCheck)
  }

  return executeCheck()
}

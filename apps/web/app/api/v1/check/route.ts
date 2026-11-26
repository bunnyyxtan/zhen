import { NextResponse } from 'next/server'
import { NotIndexedError } from '@zhen/indexer'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { parseSubjectLive, publicCheckLive } from '@/lib/live-chain'

export const runtime = 'nodejs'

export async function OPTIONS(): Promise<Response> {
  return optionsResponse()
}

export async function GET(req: Request): Promise<NextResponse> {
  const subject = await parseSubjectLive(new URL(req.url).searchParams)
  if (typeof subject === 'string') {
    return NextResponse.json({ ok: false, error: subject }, { status: 400, headers: MACHINE_CORS_HEADERS })
  }
  try {
    const res = await publicCheckLive(subject)
    return NextResponse.json(
      {
        ok: true,
        verdict: res.verdict,
        live: res.live,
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
          'x-zhen-block': String(res.verdict.checkedAtBlock),
        },
      },
    )
  } catch (e) {
    if (e instanceof NotIndexedError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: 404, headers: MACHINE_CORS_HEADERS })
    }
    console.error('check failed', e)
    return NextResponse.json({ ok: false, error: 'check failed' }, { status: 500, headers: MACHINE_CORS_HEADERS })
  }
}

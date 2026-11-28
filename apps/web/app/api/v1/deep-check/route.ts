import { NextRequest, NextResponse } from 'next/server'
import { NotIndexedError, XLAYER_CHAIN_ID } from '@zhen/indexer'
import type { Address, Hex } from 'viem'
import { badgeConfig, currentHolder } from '@/lib/badge-signer'
import { KIND, LEVEL, circuitSubject, processorSubject } from '@/lib/badge-typed'
import { MACHINE_CORS_HEADERS, optionsResponse } from '@/lib/cors'
import { deepCheckPaid, getLaunchSwitch } from '@/lib/launch-switch'
import { checkLiveRaw, parseSubjectLive } from '@/lib/live-chain'
import { getLiveDelta } from '@/lib/live-delta'
import { publicVerdict } from '@/lib/public-verdict'
import { readBadge } from '@/lib/registry'
import { runWithX402Gate } from '@/lib/x402'

export const runtime = 'nodejs'

const DEEP_CHECK_TYPES = {
  DeepCheckReceipt: [
    { name: 'subject', type: 'bytes32' },
    { name: 'kind', type: 'uint8' },
    { name: 'verdictHash', type: 'bytes32' },
    { name: 'level', type: 'uint8' },
    { name: 'checkedAtBlock', type: 'uint64' },
    { name: 'liveHeadBlock', type: 'uint64' },
    { name: 'currentHolder', type: 'address' },
    { name: 'issuedAt', type: 'uint64' },
  ],
} as const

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
  const paid = deepCheckPaid(sw)
  const extraHeaders = { 'x-zhen-launch-mode': paid ? 'paid' : 'free' }

  const executeDeepCheck = async (): Promise<NextResponse> => {
    const config = badgeConfig()
    if (!config) {
      return NextResponse.json(
        { ok: false, error: 'Signing key (ZHEN_SIGNER_KEY) is not configured for deep checks' },
        { status: 503, headers: { ...MACHINE_CORS_HEADERS, ...extraHeaders } },
      )
    }

    try {
      const [res, delta] = await Promise.all([checkLiveRaw(subject), getLiveDelta()])
      const verdict = publicVerdict(res.verdict)

      let subjectId: Hex
      let kindNum: number
      let liveHolder: Address = '0x0000000000000000000000000000000000000000'

      if (subject.kind === 'circuit') {
        kindNum = KIND.circuit
        subjectId = circuitSubject(subject.processor as Address, subject.id)
        try {
          liveHolder = (await currentHolder(subject.processor, subject.id)) as Address
        } catch {
          liveHolder = (res.circuit?.owner ?? '0x0000000000000000000000000000000000000000') as Address
        }
      } else if (subject.kind === 'processor') {
        kindNum = KIND.processor
        subjectId = processorSubject(subject.address as Address)
      } else {
        kindNum = KIND.netlist
        subjectId = subject.netlistId as Hex
      }

      const liveBadge = subject.kind === 'netlist' ? null : await readBadge(subjectId).catch(() => undefined)
      const liveHeadBlock = delta.headBlock ?? verdict.checkedAtBlock
      const issuedAt = Math.floor(Date.now() / 1000)

      const domain = {
        name: 'ZhenDeepCheck',
        version: '1',
        chainId: XLAYER_CHAIN_ID,
      } as const

      const message = {
        subject: subjectId,
        kind: kindNum,
        verdictHash: verdict.verdictHash as Hex,
        level: LEVEL[verdict.level],
        checkedAtBlock: BigInt(verdict.checkedAtBlock),
        liveHeadBlock: BigInt(liveHeadBlock),
        currentHolder: liveHolder,
        issuedAt: BigInt(issuedAt),
      }

      const signature = await config.account.signTypedData({
        domain,
        types: DEEP_CHECK_TYPES,
        primaryType: 'DeepCheckReceipt',
        message,
      })

      return NextResponse.json(
        {
          ok: true,
          verdict,
          live: res.live,
          liveFacts: {
            liveHeadBlock,
            currentHolder: subject.kind === 'circuit' ? liveHolder : null,
            badgeActive: liveBadge ? Boolean(liveBadge.active && !liveBadge.revoked) : false,
            badgeFreshness: liveBadge ? (liveBadge.level === 'clear' && verdict.level !== 'clear') || (liveBadge.level === 'caution' && verdict.level === 'danger') ? 'stale' : 'fresh' : null,
          },
          attestation: {
            domain,
            signer: config.account.address,
            signature,
            message: {
              ...message,
              checkedAtBlock: message.checkedAtBlock.toString(),
              liveHeadBlock: message.liveHeadBlock.toString(),
              issuedAt: message.issuedAt.toString(),
            },
          },
          limits: {
            chainId: 196,
            checkedAtBlock: verdict.checkedAtBlock,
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
            'x-zhen-block': String(verdict.checkedAtBlock),
          },
        },
      )
    } catch (e) {
      if (e instanceof NotIndexedError) {
        return NextResponse.json({ ok: false, error: e.message }, { status: 404, headers: { ...MACHINE_CORS_HEADERS, ...extraHeaders } })
      }
      console.error('deep check failed', e instanceof Error ? e.message : 'unknown error')
      return NextResponse.json({ ok: false, error: 'deep check failed' }, { status: 500, headers: { ...MACHINE_CORS_HEADERS, ...extraHeaders } })
    }
  }

  if (paid) {
    const label = sp.get('name') ?? sp.get('processor') ?? sp.get('netlistId') ?? 'subject'
    return runWithX402Gate(req, { kind: 'deep-check', targetLabel: label, extraHeaders }, executeDeepCheck)
  }

  return executeDeepCheck()
}

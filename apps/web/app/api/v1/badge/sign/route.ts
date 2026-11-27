import { NextResponse } from 'next/server'
import { NotIndexedError } from '@zhen/indexer'
import type { Address } from 'viem'
import { badgeConfig, currentHolder, deadlineFromNow, freshNonce, rateLimited } from '@/lib/badge-signer'
import { KIND, LEVEL, circuitSubject, processorSubject, signVerdict } from '@/lib/badge-typed'
import type { BadgeVerdict } from '@/lib/badge-typed'
import { indexDb } from '@/lib/index-db'
import { checkLiveRaw, parseSubjectLive } from '@/lib/live-chain'
import { HIDDEN_CODES, isVerdictBadgeable } from '@/lib/public-verdict'
import { countOnChainBadges } from '@/lib/badges-list'
import { PRICING } from '@/lib/pricing'
import { readFee } from '@/lib/registry'
import { isAddress } from '@/lib/subject'

export const runtime = 'nodejs'

const fail = (status: number, error: string): NextResponse => NextResponse.json({ ok: false, error }, { status })

const MAX_BODY_BYTES = 2048

/**
 * Sign a Zhen verdict so its seller can record a Verified badge on ZhenRegistry.
 * Body: { name } | { processor, id } | { processor }, plus { seller }.
 * Refuses: netlists (no holder to check), danger verdicts, a seller who is not the circuit's current holder or
 * the processor's deployer, and any case where config, the index or the chain cannot be read.
 */
export async function POST(req: Request): Promise<NextResponse> {
  const config = badgeConfig()
  if (!config) return fail(503, 'Badges are not open yet')

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  if (rateLimited(ip)) return fail(429, 'Too many requests. Try again in a minute')

  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return fail(413, 'Request body is too large')
  let body: Record<string, unknown>
  try {
    const text = await req.text()
    if (text.length > MAX_BODY_BYTES) return fail(413, 'Request body is too large')
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return fail(400, 'Send a JSON object')
    body = parsed as Record<string, unknown>
  } catch {
    return fail(400, 'Send a JSON object')
  }
  if (!isAddress(body.seller)) return fail(400, 'seller must be a 0x-prefixed 20-byte address')
  const seller = body.seller.toLowerCase() as Address

  const q = new URLSearchParams()
  for (const k of ['name', 'processor', 'id'] as const) {
    const v = body[k]
    if (typeof v === 'string' || typeof v === 'number') q.set(k, String(v))
  }
  const subject = await parseSubjectLive(q)
  if (typeof subject === 'string') return fail(400, subject)
  if (subject.kind === 'netlist') return fail(400, 'Badges cover circuits and processors, not bare netlists')

  // Enforce the 25-badge free launch cap from live on-chain mints while ZhenRegistry.fee() is still 0.
  const [fee, mintedCount] = await Promise.all([readFee(), countOnChainBadges()])
  if (fee === '0' && mintedCount >= PRICING.freeBadgesCap) {
    return fail(
      402,
      `All ${PRICING.freeBadgesCap} free launch badges have been claimed. Update ZhenRegistry fee to ${PRICING.badgeFeeAfterCapOkb} OKB via set-fee.mjs.`,
    )
  }

  let verdict
  try {
    verdict = (await checkLiveRaw(subject)).verdict
  } catch (e) {
    if (e instanceof NotIndexedError) return fail(404, e.message)
    console.error('badge check failed', e)
    return fail(500, 'check failed')
  }
  if (verdict.level === 'danger') return fail(422, 'This verdict found issues, so it cannot be badged')
  // A badge is public and permanent: never sign a verdict whose level rests on a finding the site does not show,
  // nor duplicates, common templates, or circuits failing PoD vectors.
  if (verdict.findings.some((f) => HIDDEN_CODES.has(f.code))) return fail(422, 'This verdict cannot be badged yet')
  if (!isVerdictBadgeable(verdict)) {
    const isNonOrigin = verdict.findings.some((f) => ['DUPLICATE', 'COMMON_TEMPLATE', 'OWN_REMINT', 'TRIVIAL_DESIGN'].includes(f.code))
    return fail(
      422,
      isNonOrigin
        ? 'Seller badges cover origin circuits and non-impersonating processors, not duplicates, re-mints, templates or tiny designs'
        : 'This verdict cannot be badged',
    )
  }

  let subjectId
  // What attest needs beside the signed verdict: the circuit's processor and id (zero for a processor badge).
  let attestArgs = { processor: '0x0000000000000000000000000000000000000000', id: '0' }
  if (subject.kind === 'circuit') {
    let holder: string
    try {
      holder = await currentHolder(subject.processor, subject.id)
    } catch {
      return fail(502, 'Could not read the current holder from X Layer. Try again')
    }
    if (holder !== seller) return fail(403, 'Only the current holder of this circuit can badge it')
    subjectId = circuitSubject(subject.processor as Address, subject.id)
    attestArgs = { processor: subject.processor, id: String(subject.id) }
  } else {
    const row = indexDb().prepare('SELECT creator FROM processors WHERE address = ?').get(subject.address.toLowerCase()) as
      | { creator: string | null }
      | undefined
    if (!row?.creator) return fail(422, 'This processor’s deployer is not in the index yet, so it cannot be badged')
    if (row.creator.toLowerCase() !== seller) return fail(403, 'Only the deployer of this processor can badge it')
    subjectId = processorSubject(subject.address as Address)
  }

  const message: BadgeVerdict = {
    subject: subjectId,
    kind: subject.kind === 'circuit' ? KIND.circuit : KIND.processor,
    verdictHash: verdict.verdictHash as `0x${string}`,
    level: LEVEL[verdict.level],
    checkedAtBlock: BigInt(verdict.checkedAtBlock),
    seller,
    nonce: freshNonce(),
    deadline: deadlineFromNow(),
  }
  const signature = await signVerdict(config.account, config.domain, message)

  return NextResponse.json({
    ok: true,
    chainId: config.domain.chainId,
    registry: config.domain.verifyingContract,
    verdict: {
      ...message,
      checkedAtBlock: message.checkedAtBlock.toString(),
      nonce: message.nonce.toString(),
      deadline: message.deadline.toString(),
    },
    signature,
    attest: attestArgs,
  })
}

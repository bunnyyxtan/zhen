'use client'

import { useState } from 'react'
import { verifyVerdict } from '@zhen/core'
import type { AnchorVerdict, InclusionProof } from '@zhen/core'
import { pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'

// ZhenAnchor.rootAt(uint64) selector (viem toFunctionSelector).
const SEL_ROOT_AT = '0xeaa38b41'
const RPC_TIMEOUT_MS = 8000
const ZERO_ROOT = `0x${'00'.repeat(32)}`

export interface VerifyAnchor {
  readonly address: string
  readonly chainId: number
  readonly anchored: boolean
  readonly snapshotBlock: number
  readonly latestAnchoredBlock: number | null
  readonly explorer: string
}

interface Props {
  lang: Lang
  /** Only the fields the leaf hash covers; display text never reaches the hash. */
  verdict: AnchorVerdict
  proof: InclusionProof
  anchor: VerifyAnchor
  /** Public RPC the browser reads the on-chain root through. */
  rpcUrl: string
}

type Result =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'ok' }
  | { kind: 'bad'; why: 'proof' | 'mismatch' | 'none' | 'rpc' }

const short = (h: string): string => `${h.slice(0, 10)}…${h.slice(-6)}`
const fmt = (n: number): string => n.toLocaleString('en-US')

/** Read the root ZhenAnchor holds for a snapshot block straight from X Layer, with nothing from Zhen's server. */
async function rootOnChain(rpcUrl: string, address: string, snapshotBlock: number): Promise<string | undefined> {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'eth_call',
      params: [{ to: address, data: `${SEL_ROOT_AT}${snapshotBlock.toString(16).padStart(64, '0')}` }, 'latest'],
    }),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  })
  const body = (await res.json()) as { result?: string }
  if (typeof body.result !== 'string') throw new Error('eth_call failed')
  const root = body.result.toLowerCase()
  return root === ZERO_ROOT || root === '0x' ? undefined : root
}

/** "Verify this yourself": recompute this verdict's leaf, fold its proof, and compare with the root on X Layer. */
export function VerifyPanel({ lang, verdict, proof, anchor, rpcUrl }: Props) {
  const t = pick(lang)
  const [result, setResult] = useState<Result>({ kind: 'idle' })

  async function run(): Promise<void> {
    setResult({ kind: 'running' })
    // 1. The verdict shown on this page must fold up to the root in the proof.
    if (!verifyVerdict(verdict, proof).ok) return setResult({ kind: 'bad', why: 'proof' })
    // 2. That root must be the one anchored on X Layer for this snapshot.
    try {
      const onChain = await rootOnChain(rpcUrl, anchor.address, proof.snapshotBlock)
      if (!onChain) return setResult({ kind: 'bad', why: 'none' })
      setResult(onChain === proof.root.toLowerCase() ? { kind: 'ok' } : { kind: 'bad', why: 'mismatch' })
    } catch {
      setResult({ kind: 'bad', why: 'rpc' })
    }
  }

  const message = (): string => {
    if (result.kind === 'ok') return t('Verified. This verdict is in the root anchored on X Layer.', '验证通过。这个检查结果包含在 X Layer 上锚定的根中。')
    if (result.kind === 'bad') {
      if (result.why === 'proof') return t('Does not match. This verdict does not fold up to the proof’s root.', '不匹配。这个检查结果与证明的根对不上。')
      if (result.why === 'mismatch') return t('Does not match. X Layer holds a different root for this snapshot.', '不匹配。X Layer 上这个快照的根与此不同。')
      if (result.why === 'none') return t('No root is anchored on X Layer for this snapshot yet.', 'X Layer 上还没有锚定这个快照的根。')
      return t('Could not read X Layer just now. Try again.', '暂时读不到 X Layer，请再试一次。')
    }
    return ''
  }

  return (
    <section className="vx-panel vfy" aria-labelledby="vfy-h">
      <h2 id="vfy-h" className="vx-panel__h">
        {t('Verify this yourself', '自己验证')}
      </h2>
      <p className="bdg__step">
        {anchor.anchored
          ? t('This snapshot’s root is anchored on X Layer.', '这个快照的根已锚定在 X Layer 上。')
          : t('This snapshot’s root is not anchored yet.', '这个快照的根还没有锚定。') +
            (anchor.latestAnchoredBlock ? ` ${t('Latest anchored block', '最近锚定的区块')} ${fmt(anchor.latestAnchoredBlock)}.` : '')}
      </p>
      <dl className="vx-facts">
        <div>
          <dt>{t('Snapshot block', '快照区块')}</dt>
          <dd>{fmt(proof.snapshotBlock)}</dd>
        </div>
        <div>
          <dt>{t('Root', '根')}</dt>
          <dd title={proof.root}>{short(proof.root)}</dd>
        </div>
        <div>
          <dt>{t('Proof', '证明')}</dt>
          <dd>{t(`${proof.proof.length} hashes`, `${proof.proof.length} 个哈希`)}</dd>
        </div>
        <div>
          <dt>{t('Anchor contract', '锚定合约')}</dt>
          <dd>
            <a href={anchor.explorer} target="_blank" rel="noopener noreferrer">
              {short(anchor.address)}
            </a>
          </dd>
        </div>
      </dl>
      <div className="bdg__act">
        <button type="button" className="btn btn--secondary" onClick={run} disabled={result.kind === 'running'}>
          {result.kind === 'running' ? t('Checking…', '检查中…') : t('Verify in your browser', '在浏览器中验证')}
        </button>
      </div>
      {result.kind === 'ok' || result.kind === 'bad' ? (
        <p className="vfy__res" role="status" data-ok={result.kind === 'ok' || undefined}>
          {message()}
        </p>
      ) : null}
    </section>
  )
}

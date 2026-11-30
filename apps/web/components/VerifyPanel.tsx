'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { verifyVerdict } from '@zhen/core'
import type { AnchorVerdict, InclusionProof } from '@zhen/core'
import { pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import { CopyIcon } from './CopyIcon'

// ZhenAnchor.rootAt(uint64) selector and Anchored(bytes32,uint64,address) event topic.
const SEL_ROOT_AT = '0xeaa38b41'
const TOPIC_ANCHORED = '0x04c6e8902af2455403f7e7d6149fbf152c5b047361b508768fbc613faadf38bf'
const RPC_TIMEOUT_MS = 8000
const ZERO_ROOT = `0x${'00'.repeat(32)}`
const EXPLORER_TX = 'https://web3.okx.com/explorer/x-layer/tx/'

export interface VerifyAnchor {
  readonly address: string
  readonly chainId: number
  readonly anchored: boolean
  readonly snapshotBlock: number
  readonly latestAnchoredBlock: number | null
  readonly explorer: string
  readonly txHash?: string | null
  readonly txExplorer?: string | null
}

interface Props {
  lang: Lang
  /** Only the fields the leaf hash covers; display text never reaches the hash. */
  verdict: AnchorVerdict
  proof: InclusionProof
  anchor: VerifyAnchor
  /** Public RPC the browser reads the on-chain root through. */
  rpcUrl: string
  /** The engine hash (v1, signed into badges and receipts); shown under Technical details only. */
  engineHash?: string
}

export type VerifyResultState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running' }
  /** The automatic check on page load could not reach X Layer; the button is still there to try by hand. */
  | { readonly kind: 'unreached' }
  /** `fresh` is true for a few seconds after a manual re-check, so the banner can say "Verified just now". */
  | { readonly kind: 'ok'; readonly snapshotBlock: number; readonly txHash: string | null; readonly explorer: string; readonly fresh?: boolean }
  | { readonly kind: 'bad'; readonly why: 'proof' | 'mismatch' | 'none' | 'rpc'; readonly snapshotBlock: number; readonly explorer: string }

interface VerifyScopeValue {
  readonly state: VerifyResultState
  readonly setState: (next: VerifyResultState) => void
  /** Set by VerifyPanel so the banner's "Check again" can start a new check. */
  readonly rerun: { current: (() => void) | null }
}

const VerifyContext = createContext<VerifyScopeValue | null>(null)

/** Wraps the verdict sheet so VerifyPanel in the sidebar can surface its result right near the verdict line. */
export function VerifyScope({ children, initial }: { children: ReactNode; initial?: VerifyResultState }) {
  const [state, setState] = useState<VerifyResultState>(initial ?? { kind: 'idle' })
  const rerun = useRef<(() => void) | null>(null)
  return <VerifyContext.Provider value={{ state, setState, rerun }}>{children}</VerifyContext.Provider>
}

const short = (h: string): string => `${h.slice(0, 10)}…${h.slice(-6)}`
const fmt = (n: number): string => n.toLocaleString('en-US')
const word = (n: number): string => n.toString(16).padStart(64, '0')

/** Read the root ZhenAnchor holds for a snapshot block straight from X Layer, with nothing from Zhen's server. */
async function rootOnChain(rpcUrl: string, address: string, snapshotBlock: number): Promise<string | undefined> {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'eth_call',
      params: [{ to: address, data: `${SEL_ROOT_AT}${word(snapshotBlock)}` }, 'latest'],
    }),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  })
  const body = (await res.json()) as { result?: string }
  if (typeof body.result !== 'string') throw new Error('eth_call failed')
  const root = body.result.toLowerCase()
  return root === ZERO_ROOT || root === '0x' ? undefined : root
}

/** Look up the Anchored event transaction hash directly from X Layer RPC logs near snapshotBlock. */
async function anchorTxOnChain(rpcUrl: string, address: string, root: string, snapshotBlock: number): Promise<string | null> {
  const snapTopic = `0x${word(snapshotBlock)}`
  const batch = Array.from({ length: 12 }, (_, i) => {
    const from = snapshotBlock + i * 100
    const to = from + 99
    return {
      jsonrpc: '2.0',
      id: i + 1,
      method: 'eth_getLogs',
      params: [
        {
          address,
          topics: [TOPIC_ANCHORED, root.toLowerCase(), snapTopic],
          fromBlock: `0x${from.toString(16)}`,
          toBlock: `0x${to.toString(16)}`,
        },
      ],
    }
  })
  try {
    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(batch),
      signal: AbortSignal.timeout(4000),
    })
    const items = (await res.json()) as { result?: { transactionHash?: string }[] }[]
    if (Array.isArray(items)) {
      for (const item of items) {
        const tx = item.result?.[0]?.transactionHash
        if (tx) return tx.toLowerCase()
      }
    }
  } catch {
    // Best-effort log lookup; rootAt() is the authoritative check.
  }
  return null
}

function CheckIcon() {
  return (
    <svg className="vfy-card__icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="m5 8.2 2 2 4-4.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function FailIcon() {
  return (
    <svg className="vfy-card__icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 4.6v4.1M8 11.2h.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function ResultBlock({ state, lang, className, action }: { state: VerifyResultState; lang: Lang; className?: string; action?: ReactNode }) {
  const t = pick(lang)
  if (state.kind !== 'ok' && state.kind !== 'bad') return null

  if (state.kind === 'ok') {
    const txUrl = state.txHash ? `${EXPLORER_TX}${state.txHash}` : state.explorer
    return (
      <div className={`vfy-card${className ? ` ${className}` : ''}`} data-state="ok" role="status">
        <CheckIcon />
        <div className="vfy-card__body">
          <p className="vfy-card__title">
            {state.fresh ? t('Verified just now', '刚刚验证通过') : t('Verified against the X Layer anchor', '已对照 X Layer 锚定根验证通过')}
          </p>
          <p className="vfy-card__meta">
            <span>
              {t('Snapshot block', '快照区块')} <b>{fmt(state.snapshotBlock)}</b>
            </span>
            {' · '}
            <a href={txUrl} target="_blank" rel="noopener noreferrer">
              {state.txHash ? `${t('Anchor tx', '锚定交易')} ${short(state.txHash)}` : t('Anchor contract on X Layer', '查看 X Layer 锚定合约')}
            </a>
            {action ? <>{' · '}{action}</> : null}
          </p>
        </div>
      </div>
    )
  }

  const reason =
    state.why === 'proof'
      ? t('This verdict does not fold up to the proof’s Merkle root.', '当前检查结果计算出的哈希与证明的 Merkle 根不一致。')
      : state.why === 'mismatch'
        ? t('ZhenAnchor on X Layer holds a different root for this snapshot block.', 'X Layer 上 ZhenAnchor 记录的该快照区块根与此证明不一致。')
        : state.why === 'none'
          ? t('No Merkle root is anchored on X Layer for this snapshot block yet.', 'X Layer 上尚未锚定该快照区块的 Merkle 根。')
          : t('Could not reach the X Layer RPC right now. Please try again.', '暂时无法读取 X Layer RPC，请稍后再试。')

  return (
    <div className={`vfy-card${className ? ` ${className}` : ''}`} data-state="bad" role="alert">
      <FailIcon />
      <div className="vfy-card__body">
        <p className="vfy-card__title">{t('Anchor verification failed', '链上锚定验证未通过')}</p>
        <p className="vfy-card__meta">
          <span>{reason}</span>
          {' · '}
          <span>
            {t('Snapshot block', '快照区块')} <b>{fmt(state.snapshotBlock)}</b>
          </span>
          {' · '}
          <a href={state.explorer} target="_blank" rel="noopener noreferrer">
            {t('Inspect contract', '查看锚定合约')}
          </a>
        </p>
      </div>
    </div>
  )
}

/** Prominent verification banner rendered right below the verdict headline inside Reading. */
export function VerifyBanner({ lang }: { lang: Lang }) {
  const t = pick(lang)
  const scope = useContext(VerifyContext)
  if (!scope) return null
  if (scope.state.kind === 'running') {
    return (
      <p className="vfy-note" role="status">
        <span className="vfy-spin" aria-hidden="true" />
        {t('Checking this verdict against the X Layer anchor…', '正在对照 X Layer 锚定根检查这个结果…')}
      </p>
    )
  }
  if (scope.state.kind === 'unreached') {
    return (
      <p className="vfy-note" role="status">
        {t('Could not reach X Layer to check the anchor just now.', '暂时无法连接 X Layer 检查锚定根。')}{' '}
        <a href="#vfy-h">{t('Verify it yourself', '自己验证')}</a>
      </p>
    )
  }
  const again = (
    <button type="button" className="vfy-again" onClick={() => scope.rerun.current?.()}>
      {t('Check again', '重新检查')}
    </button>
  )
  return <ResultBlock state={scope.state} lang={lang} className="vfy-card--banner" action={scope.state.kind === 'ok' ? again : undefined} />
}

/** "Verify this yourself": recompute this verdict's leaf, fold its proof, and compare with the root on X Layer. */
export function VerifyPanel({ lang, verdict, proof, anchor, rpcUrl, engineHash }: Props) {
  const t = pick(lang)
  const scope = useContext(VerifyContext)
  const [local, setLocal] = useState<VerifyResultState>({ kind: 'idle' })
  const result = scope ? scope.state : local

  function update(next: VerifyResultState): void {
    setLocal(next)
    scope?.setState(next)
  }

  // The page checks itself once on load, in this browser, so the result shows under the headline without a click.
  // Only a failed proof or a different root on chain shows red then; a flaky RPC gets a quiet line instead.
  const started = useRef(false)
  useEffect(() => {
    if (started.current || !anchor.anchored) return
    started.current = true
    if (result.kind === 'ok') {
      // The server already checked and the page shows it. This browser re-checks quietly and only speaks up if it disagrees.
      void check(true).then((next) => {
        if (next.kind === 'bad') update(next)
      })
      return
    }
    void run(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A manual check shows its spinner for at least this long, so a fast answer still reads as work done.
  const runId = useRef(0)
  async function run(auto = false): Promise<void> {
    const id = ++runId.current
    update({ kind: 'running' })
    const floor = auto ? Promise.resolve() : new Promise<void>((done) => setTimeout(done, 700))
    const next = await check(auto)
    await floor
    if (runId.current !== id) return
    if (next.kind !== 'ok' || auto) {
      update(next)
      return
    }
    update({ ...next, fresh: true })
    setTimeout(() => {
      if (runId.current === id) update(next)
    }, 4000)
  }

  // The banner's "Check again" runs the same check.
  useEffect(() => {
    if (scope) scope.rerun.current = () => void run()
  })

  async function check(auto: boolean): Promise<VerifyResultState> {
    // 1. The verdict shown on this page must fold up to the root in the proof.
    if (!verifyVerdict(verdict, proof).ok) {
      return { kind: 'bad', why: 'proof', snapshotBlock: proof.snapshotBlock, explorer: anchor.explorer }
    }
    // 2. That root must be the one anchored on X Layer for this snapshot; resolve the anchor tx in parallel.
    try {
      const [onChain, chainTx] = await Promise.all([
        rootOnChain(rpcUrl, anchor.address, proof.snapshotBlock),
        auto && anchor.txHash ? Promise.resolve(null) : anchorTxOnChain(rpcUrl, anchor.address, proof.root, proof.snapshotBlock),
      ])
      if (!onChain) {
        return auto ? { kind: 'unreached' } : { kind: 'bad', why: 'none', snapshotBlock: proof.snapshotBlock, explorer: anchor.explorer }
      }
      if (onChain !== proof.root.toLowerCase()) {
        return { kind: 'bad', why: 'mismatch', snapshotBlock: proof.snapshotBlock, explorer: anchor.explorer }
      }
      return {
        kind: 'ok',
        snapshotBlock: proof.snapshotBlock,
        txHash: chainTx ?? anchor.txHash ?? null,
        explorer: anchor.explorer,
      }
    } catch {
      return auto ? { kind: 'unreached' } : { kind: 'bad', why: 'rpc', snapshotBlock: proof.snapshotBlock, explorer: anchor.explorer }
    }
  }

  const knownTx = (result.kind === 'ok' ? result.txHash : null) ?? anchor.txHash ?? null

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
      <div className="bdg__act">
        <button type="button" className="btn btn--secondary" onClick={() => void run()} disabled={result.kind === 'running'}>
          {result.kind === 'running' ? <span className="vfy-spin" aria-hidden="true" /> : null}
          {result.kind === 'running'
            ? t('Checking…', '检查中…')
            : result.kind === 'ok'
              ? result.fresh
                ? t('Verified just now', '刚刚验证通过')
                : t('Verified · Check again', '已验证通过 · 重新检查')
              : result.kind === 'bad'
                ? t('Check again', '重新检查')
                : t('Verify in your browser', '在浏览器中验证')}
        </button>
      </div>
      {/* Inside a verdict page the result shows once, under the headline (VerifyBanner). */}
      {scope ? null : <ResultBlock state={result} lang={lang} />}
      <details className="vfy-tech">
      <summary>{t('Technical details', '技术细节')}</summary>
      <dl className="vx-facts">
        <div>
          <dt>{t('Snapshot block', '快照区块')}</dt>
          <dd>{fmt(proof.snapshotBlock)}</dd>
        </div>
        <div>
          <dt>{t('Root', '根')}</dt>
          <dd title={proof.root}>{short(proof.root)}<CopyIcon value={proof.root} /></dd>
        </div>
        <div>
          <dt>{t('Proof', '证明')}</dt>
          <dd>{t(`${proof.proof.length} hashes`, `${proof.proof.length} 个哈希`)}</dd>
        </div>
        <div>
          <dt>{t('Public proof hash (v2, anchored)', '公开证明哈希（v2，已锚定）')}</dt>
          <dd title={proof.verdictHash}>{short(proof.verdictHash)}<CopyIcon value={proof.verdictHash} /></dd>
        </div>
        {engineHash ? (
          <div>
            <dt>{t('Engine hash (signed into badges and receipts)', '引擎哈希（写入徽章与回执签名）')}</dt>
            <dd title={engineHash}>{short(engineHash)}<CopyIcon value={engineHash} /></dd>
          </div>
        ) : null}
        <div>
          <dt>{t('Anchor contract', '锚定合约')}</dt>
          <dd>
            <a href={anchor.explorer} target="_blank" rel="noopener noreferrer">
              {short(anchor.address)}
            </a>
            <CopyIcon value={anchor.address} />
          </dd>
        </div>
        {knownTx ? (
          <div>
            <dt>{t('Anchor tx', '锚定交易')}</dt>
            <dd>
              <a href={`${EXPLORER_TX}${knownTx}`} target="_blank" rel="noopener noreferrer">
                {short(knownTx)}
              </a>
              <CopyIcon value={knownTx} />
            </dd>
          </div>
        ) : null}
      </dl>
      <p className="bdg__step">
        {t(
          'To verify, recompute the public proof hash: the v2 hash of the verdict on this page, titles and details included. The engine hash is the older v1 hash over every finding Zhen computed; it equals the v1 hash of the findings shown here unless some are hidden from the public view, and it is what badges and receipts sign.',
          '验证时请重新计算公开证明哈希：即本页结果的 v2 哈希（含标题与说明）。引擎哈希是 Zhen 计算出的全部发现的旧版 v1 哈希；除非有发现不对公众显示，否则它等于本页所示发现的 v1 哈希，徽章与回执签名使用的就是它。',
        )}
      </p>
      </details>
    </section>
  )
}

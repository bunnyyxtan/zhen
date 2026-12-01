'use client'

import { useEffect, useRef, useState } from 'react'
import type { EIP1193Provider, Hash } from 'viem'
import { pick } from '@/lib/lang'
import { PRICING } from '@/lib/pricing'
import type { Lang, T } from '@/lib/lang'
import type { BadgeView, SignResponse } from '@/lib/registry-abi'
import { useWalletSession } from '@/lib/wallet-session'
import { WalletPicker } from './WalletPicker'

interface Props {
  lang: Lang
  /** The badge on X Layer: null when there is none, undefined when it could not be read just now. */
  badge: BadgeView | null | undefined
  /** Badges are open and this verdict may be badged. */
  canRecord: boolean
  /** What the sign API needs to name the subject. */
  request: { processor: string; id?: number }
  kind: 'circuit' | 'processor'
  explorer: string
  /** Today's public verdict level, to flag a badge whose check is better than today's. */
  currentLevel?: 'danger' | 'caution' | 'clear'
  /** The registry's fee in OKB, "0" while badges are free; undefined when X Layer could not be read. */
  fee?: string
}

type Step = 'idle' | 'wallet' | 'sign' | 'confirm' | 'wait' | 'done'

const WALLET_TIMEOUT_MS = 90_000
const CONFIRM_TIMEOUT_MS = 5 * 60_000
const FOCUS_GRACE_MS = 2_000

/** The holder of a circuit, read from the processor's ownerOf() over X Layer's public RPC. Undefined when it cannot be read. */
async function currentOwner(processor: string, id: number): Promise<string | undefined> {
  try {
    const res = await fetch('https://rpc.xlayer.tech', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: processor, data: `0x6352211e${id.toString(16).padStart(64, '0')}` }, 'latest'] }),
      signal: AbortSignal.timeout(4000),
    })
    const body = (await res.json()) as { result?: string }
    return typeof body.result === 'string' && body.result.length >= 66 ? `0x${body.result.slice(-40)}`.toLowerCase() : undefined
  } catch {
    return undefined
  }
}

/** The flow stopped on Zhen's side (Cancel, a closed wallet window, or a time limit); the text says which. */
class StoppedError extends Error {}

const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`
const fmt = (n: number): string => n.toLocaleString('en-US')

/** The sign API's refusals and wallet errors in words a seller can act on. */
function errorText(e: unknown, status: number | undefined, t: T): string {
  if (e instanceof StoppedError) return e.message
  const err = e as { code?: number; shortMessage?: string; message?: string; cause?: { code?: number } }
  const code = err.code ?? err.cause?.code
  const msg = `${err.shortMessage ?? ''} ${err.message ?? ''}`
  if (code === 4001 || /rejected|denied/i.test(msg)) return t('You cancelled in the wallet.', '你在钱包中取消了。')
  if (/StaleVerdict/.test(msg)) return t('You already recorded a badge for this snapshot. Try again after the next snapshot refresh.', '这个快照你已经记录过徽章了。下次快照刷新后再试。')
  if (/NotHolder/.test(msg)) return t('This wallet no longer holds the circuit.', '这个钱包已经不再持有这个电路。')
  if (/BadSignature|SubjectMismatch|NotSeller|NonceUsed|FutureBlock|DangerNotBadged/.test(msg)) return t('X Layer would reject this badge, so nothing was sent. Try again later.', 'X Layer 会拒绝这个徽章，所以没有发送任何交易。请稍后再试。')
  if (/SubjectRevoked/.test(msg)) return t('Zhen revoked the badge for this subject, so it cannot be recorded again.', 'Zhen 已撤销这个对象的徽章，不能再次记录。')
  if (/Expired/.test(msg)) return t('The signature expired. Start again.', '签名已过期，请重新开始。')
  if (/insufficient funds/i.test(msg)) return t('Not enough OKB for the fee and gas.', 'OKB 不足以支付费用和 gas。')
  if (status === 403) return t('Only the current holder of this circuit, or the deployer of this processor, can record a badge.', '只有这个电路的当前持有者，或这个处理器的部署者，才能记录徽章。')
  if (status === 503) return t('Badges are not open yet.', '徽章功能还没有开放。')
  if (status === 429) return t('Too many requests. Try again in a minute.', '请求太多，请一分钟后再试。')
  if (status === 502) return t('Could not read X Layer just now. Try again.', '暂时读不到 X Layer，请再试一次。')
  if (status === 422) return t('This verdict cannot be badged.', '这个检查结果不能记录徽章。')
  return t('Something went wrong. Try again.', '出了点问题，请再试一次。')
}

/** A subject's seller badge on X Layer, and for its holder or deployer, the button to record one. */
export function BadgePanel({ lang, badge: initial, canRecord, request, kind, explorer, currentLevel, fee }: Props) {
  const t = pick(lang)
  const [step, setStep] = useState<Step>('idle')
  const [error, setError] = useState<string>()
  const [tx, setTx] = useState<Hash>()
  // After a successful attest the card shows the new badge at once; the server's copy refreshes within a minute.
  const [recorded, setRecorded] = useState<BadgeView>()
  const [copied, setCopied] = useState<'link' | 'svg'>()
  const badge = recorded ?? initial

  function copyText(kind: 'link' | 'svg'): void {
    const origin = window.location.origin
    const text =
      kind === 'link'
        ? window.location.href
        : `[![Zhen](${origin}/api/v1/badge/svg?processor=${request.processor}${request.id != null ? `&id=${request.id}` : ''})](${window.location.href})`
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(kind)
      window.setTimeout(() => setCopied((cur) => (cur === kind ? undefined : cur)), 2000)
    })
  }

  const [picking, setPicking] = useState(false)
  const session = useWalletSession()
  // A wallet that is closed without an answer never settles its request, so every wallet call races this stop signal.
  const stopRef = useRef<((text: string) => void) | undefined>(undefined)
  // The OKX Wallet app answers from another app or another device: leaving the page is part of its flow, and scanning a
  // QR code takes longer than an extension popup.
  const remoteRef = useRef(false)
  const guard = <R,>(p: Promise<R>, ms = remoteRef.current ? CONFIRM_TIMEOUT_MS : WALLET_TIMEOUT_MS): Promise<R> => {
    let timer: number | undefined
    const stop = new Promise<never>((_, reject) => {
      stopRef.current = (text) => reject(new StoppedError(text))
      timer = window.setTimeout(() => stopRef.current?.(t('Your wallet did not answer in time. Nothing was sent; try again.', '钱包没有及时回应，没有发送任何交易，请再试一次。')), ms)
    })
    return Promise.race([p, stop]).finally(() => {
      window.clearTimeout(timer)
      stopRef.current = undefined
    })
  }
  const stopText = (s: Step): string =>
    s === 'confirm'
      ? t('Stopped waiting. If your wallet still shows the request, reject it there.', '已停止等待。如果钱包里还有这笔请求，请在钱包中拒绝。')
      : t('Stopped. Nothing was sent.', '已停止，没有发送任何交易。')

  // Coming back to the page while the wallet still has not answered usually means its window was closed: after a
  // short grace (an approval settles within it), stop waiting instead of showing "Connecting" forever.
  useEffect(() => {
    if ((step !== 'wallet' && step !== 'confirm') || remoteRef.current) return
    const t = pick(lang)
    let timer: number | undefined
    const onFocus = (): void => {
      window.clearTimeout(timer)
      timer = window.setTimeout(
        () =>
          stopRef.current?.(
            step === 'wallet'
              ? t('The wallet closed without connecting. Nothing was sent.', '钱包没有连接就关闭了，没有发送任何交易。')
              : t('The wallet closed without confirming. Nothing was sent.', '钱包没有确认就关闭了，没有发送任何交易。'),
          ),
        FOCUS_GRACE_MS,
      )
    }
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.clearTimeout(timer)
    }
  }, [step, lang])

  async function record(eth: EIP1193Provider): Promise<void> {
    setError(undefined)
    let status: number | undefined
    try {
      // Already connected (header chip): nothing to connect, so go straight to the holder check.
      setStep(session ? 'sign' : 'wallet')
      const [{ createPublicClient, createWalletClient, custom, http }, { xLayer }, { REGISTRY_ABI, attestArgs, BUILDER_CODE }, { Attribution }] = await Promise.all([
        import('viem'),
        import('viem/chains'),
        import('@/lib/registry-abi'),
        import('ox/erc8021'),
      ])
      const dataSuffix = BUILDER_CODE ? Attribution.toDataSuffix({ codes: [BUILDER_CODE] }) : undefined
      const wallet = createWalletClient({ chain: xLayer, transport: custom(eth), dataSuffix })
      const [account] = await guard(wallet.requestAddresses())
      if (!account) throw new Error('no account')
      // A circuit can only be badged by its current holder. X Layer's public RPC answers in a fraction of a second, so a
      // wallet that is not the holder hears so now, not after the signing steps. If the read fails the server decides.
      if (kind === 'circuit' && request.id != null) {
        const owner = await currentOwner(request.processor, request.id)
        if (owner && owner !== account.toLowerCase()) {
          throw new StoppedError(
            t(
              'This wallet does not hold this circuit, so it cannot record a badge. Only the current holder can. Connect the holder wallet and try again.',
              '这个钱包不持有这个电路，所以不能记录徽章。只有当前持有者可以。请连接持有者的钱包后再试。',
            ),
          )
        }
      }
      try {
        await guard(wallet.switchChain({ id: xLayer.id }))
      } catch (e) {
        if ((e as { code?: number }).code !== 4902) throw e
        await guard(wallet.addChain({ chain: xLayer }))
      }

      setStep('sign')
      const res = await fetch('/api/v1/badge/sign', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...request, seller: account }),
      })
      status = res.status
      const body = (await res.json()) as SignResponse | { ok: false; error: string }
      if (!body.ok) throw new Error(body.error)
      if (body.chainId !== xLayer.id) throw new Error('wrong chain')
      status = undefined

      setStep('confirm')
      // ponytail: read and simulate over X Layer's public RPC instead of the wallet's transport so slow custom RPCs do not stall confirmation.
      const reader = createPublicClient({ chain: xLayer, transport: http() })
      const fee = await reader.readContract({ address: body.registry, abi: REGISTRY_ABI, functionName: 'fee' })
      // Simulate first: a badge X Layer would reject never reaches the wallet, and the error names why.
      const { request: call } = await reader.simulateContract({
        account,
        address: body.registry,
        abi: REGISTRY_ABI,
        functionName: 'attest',
        args: attestArgs(body),
        value: fee,
      })
      // Reviewing a transaction can take a while, so the confirm step gets a longer limit than connecting.
      const hash = await guard(wallet.writeContract(call), CONFIRM_TIMEOUT_MS)
      setTx(hash)
      setStep('wait')
      const receipt = await reader.waitForTransactionReceipt({ hash })
      if (receipt.status !== 'success') throw new Error('reverted')
      setRecorded({
        seller: account.toLowerCase(),
        checkedAtBlock: Number(body.verdict.checkedAtBlock),
        issuedAtBlock: Number(receipt.blockNumber),
        level: body.verdict.level === 0 ? 'clear' : 'caution',
        revoked: false,
        active: true,
      })
      setStep('done')
    } catch (e) {
      setStep('idle')
      setError(errorText(e, status, t))
    }
  }

  const busy = step !== 'idle' && step !== 'done'
  // An active badge that still matches today's check needs nothing more; a lapsed one or a changed level may be recorded again.
  const settled = step === 'done' || (!!badge && badge.active && !badge.revoked && (!currentLevel || currentLevel === badge.level))
  const STEP: Record<Step, string> = {
    idle: '',
    wallet: t('Connecting your wallet…', '正在连接钱包…'),
    sign: t('Checking that this wallet may badge it…', '正在确认这个钱包能否记录徽章…'),
    confirm: t('Confirm the transaction in your wallet.', '请在钱包中确认交易。'),
    wait: t('Waiting for X Layer…', '正在等待 X Layer 确认…'),
    done: t('Recorded on X Layer.', '已记录到 X Layer。'),
  }

  return (
    <section className="bdg vx-panel" aria-labelledby="bdg-h">
      <div className="bdg__top">
        <h2 id="bdg-h" className="vx-panel__h">
          {t('Seller badge', '卖家徽章')}
        </h2>
        <span className="bdg__chip" data-state={badge ? (badge.revoked ? 'revoked' : badge.active ? 'active' : 'lapsed') : 'none'}>
          {badge === undefined
            ? t('Unread', '未读取')
            : badge === null
              ? t('None yet', '还没有')
              : badge.revoked
                ? t('Revoked', '已撤销')
                : badge.active
                  ? t('On X Layer', '已上链')
                  : t('Lapsed', '已失效')}
        </span>
      </div>
      {badge === undefined ? (
        <p className="bdg__note">{t('Could not read X Layer just now.', '暂时读不到 X Layer。')}</p>
      ) : badge === null ? (
        <p className="bdg__note">{t('No seller badge on X Layer yet.', 'X Layer 上还没有卖家徽章。')}</p>
      ) : (
        <div className="bdg__card" data-active={badge.active || undefined}>
          <p className="bdg__state">
            {badge.revoked
              ? t('Revoked by Zhen', '已被 Zhen 撤销')
              : badge.active
                ? t('Active', '有效')
                : t('No longer counts: the circuit changed hands', '已失效：电路已经转手')}
          </p>
          <p className="bdg__line">
            {t('Recorded by', '记录者')}{' '}
            <a className="mono" href={`${explorer}/address/${badge.seller}`} rel="noopener noreferrer">
              {short(badge.seller)}
            </a>{' '}
            {t(`at block ${fmt(badge.issuedAtBlock)}`, `，区块 ${fmt(badge.issuedAtBlock)}`)}
          </p>
          <p className="bdg__line">
            {t(`Checked by Zhen at block ${fmt(badge.checkedAtBlock)}`, `Zhen 检查于区块 ${fmt(badge.checkedAtBlock)}`)}
            {' · '}
            {badge.level === 'clear' ? t('no issues found', '没有发现问题') : t('worth a closer look', '值得细看')}
          </p>
          {currentLevel && currentLevel !== 'clear' && (badge.level === 'clear' || currentLevel === 'danger') ? (
            <p className="bdg__line bdg__warn">
              {t('Zhen’s latest check finds more than this badge did. Read the verdict above.', 'Zhen 最新的检查发现的问题比这个徽章记录时更多，请看上方的检查结果。')}
            </p>
          ) : null}
          {badge.active && !badge.revoked ? (
            <div className="bdg__share">
              <button type="button" className="bdg__copy" onClick={() => copyText('link')}>
                {copied === 'link' ? t('Copied link', '已复制链接') : t('Copy link', '复制链接')}
              </button>
              <button type="button" className="bdg__copy" onClick={() => copyText('svg')}>
                {copied === 'svg' ? t('Copied badge SVG', '已复制徽章 SVG') : t('Copy badge SVG', '复制徽章 SVG')}
              </button>
            </div>
          ) : null}
        </div>
      )}
      {canRecord ? (
        <div className="bdg__act">
          {settled ? null : (
            <>
              <p className="bdg__note">
                {kind === 'circuit'
                  ? t('Hold this circuit? Record Zhen’s check on X Layer so buyers can see it.', '你持有这个电路吗？把 Zhen 的检查记录到 X Layer 上，买家就能看到。')
                  : t('Deployed this processor? Record Zhen’s check on X Layer so buyers can see it.', '这个处理器是你部署的吗？把 Zhen 的检查记录到 X Layer 上，买家就能看到。')}{' '}
                {fee === '0'
                  ? t(`First ${PRICING.freeBadgesCap} badges are free (you pay only the gas), then ${PRICING.badgeFeeAfterCapOkb} OKB.`, `前 ${PRICING.freeBadgesCap} 枚徽章免费（只需支付 gas），之后 ${PRICING.badgeFeeAfterCapOkb} OKB。`)
                  : fee
                    ? t(`Fee ${fee} OKB plus gas; your wallet shows the exact amount.`, `费用 ${fee} OKB 加 gas，以钱包显示的金额为准。`)
                    : t('Your wallet shows the fee and gas before you confirm.', '确认前，钱包会显示费用和 gas。')}
              </p>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  // Already connected (header chip): use that wallet at once instead of asking again.
                  if (!session) return setPicking(true)
                  remoteRef.current = session.remote === true
                  void record(session.provider)
                }}
                disabled={busy}
              >
                {t('Record a badge', '记录徽章')}
              </button>
            </>
          )}
          <WalletPicker
            lang={lang}
            fee={fee}
            open={picking}
            onClose={() => setPicking(false)}
            onPick={(w) => {
              setPicking(false)
              remoteRef.current = w.remote === true
              void record(w.provider)
            }}
          />
          {step !== 'idle' ? (
            <p className="bdg__step" role="status">
              {STEP[step]}
              {tx ? (
                <>
                  {' '}
                  <a href={`${explorer}/tx/${tx}`} rel="noopener noreferrer">
                    {t('View transaction', '查看交易')}
                  </a>
                </>
              ) : null}
              {step === 'wallet' || step === 'confirm' ? (
                <button type="button" className="bdg__cancel" onClick={() => stopRef.current?.(stopText(step))}>
                  {t('Cancel', '取消')}
                </button>
              ) : null}
            </p>
          ) : null}
          {error ? (
            <p className="bdg__err" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

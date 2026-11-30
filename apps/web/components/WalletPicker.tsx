'use client'

import { useEffect, useRef, useState } from 'react'
import type { EIP1193Provider } from 'viem'
import { pick } from '@/lib/lang'
import { okxAppProvider, warmOkxConnect } from '@/lib/okx-connect'
import type { Lang } from '@/lib/lang'

/** A wallet the browser announced (EIP-6963), or the legacy window.ethereum when none did. */
export interface FoundWallet {
  readonly id: string
  readonly name: string
  /** A data:image URI from the wallet itself, or undefined. */
  readonly icon?: string
  readonly rdns?: string
  readonly provider: EIP1193Provider
  /** Answers from the OKX Wallet app through OKX Connect, so the user leaves this page (or scans a QR code) to sign. */
  readonly remote?: boolean
}

interface Announce {
  info: { uuid: string; name: string; icon: string; rdns: string }
  provider: EIP1193Provider
}

const OKX_RDNS = 'com.okex.wallet'
const OKX_DOWNLOAD = 'https://web3.okx.com/download'

/** Only an image data URI is shown; anything else a wallet announces is dropped. */
const safeIcon = (icon: string | undefined): string | undefined => (icon && /^data:image\/(svg\+xml|png|webp|jpeg|gif)[;,]/.test(icon) ? icon : undefined)

/** Every EIP-6963 wallet in this browser, OKX Wallet first; window.ethereum alone when no wallet announces itself. */
export function useWallets(open: boolean): FoundWallet[] {
  const [found, setFound] = useState<FoundWallet[]>([])
  useEffect(() => {
    if (!open) return
    const seen = new Map<string, FoundWallet>()
    const onAnnounce = (e: Event): void => {
      const d = (e as CustomEvent<Announce>).detail
      if (!d?.info?.uuid || !d.provider || seen.has(d.info.rdns || d.info.uuid)) return
      seen.set(d.info.rdns || d.info.uuid, { id: d.info.uuid, name: d.info.name, icon: safeIcon(d.info.icon), rdns: d.info.rdns, provider: d.provider })
      setFound([...seen.values()].sort((a, b) => Number(b.rdns === OKX_RDNS) - Number(a.rdns === OKX_RDNS)))
    }
    window.addEventListener('eip6963:announceProvider', onAnnounce)
    window.dispatchEvent(new Event('eip6963:requestProvider'))
    // Older wallets never announce: after a moment, fall back to whatever injected window.ethereum.
    const fallback = window.setTimeout(() => {
      if (seen.size > 0) return
      const w = window as unknown as { okxwallet?: EIP1193Provider; ethereum?: EIP1193Provider }
      const legacy: FoundWallet[] = []
      if (w.okxwallet) legacy.push({ id: 'okxwallet', name: 'OKX Wallet', rdns: OKX_RDNS, provider: w.okxwallet })
      if (w.ethereum && w.ethereum !== w.okxwallet) legacy.push({ id: 'injected', name: 'Browser wallet', provider: w.ethereum })
      setFound(legacy)
    }, 400)
    return () => {
      window.removeEventListener('eip6963:announceProvider', onAnnounce)
      window.clearTimeout(fallback)
    }
  }, [open])
  return found
}

/** OKX Wallet's five-square mark, drawn in the icon tile's ink. */
function OkxMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16">
      <rect x="3" y="3" width="6" height="6" rx="1" />
      <rect x="15" y="3" width="6" height="6" rx="1" />
      <rect x="9" y="9" width="6" height="6" rx="1" />
      <rect x="3" y="15" width="6" height="6" rx="1" />
      <rect x="15" y="15" width="6" height="6" rx="1" />
    </svg>
  )
}

interface WalletPickerProps {
  lang: Lang
  /** 'badge' records an on-chain badge; 'audit' reads the wallet address to open its /a/<address> portfolio. */
  mode?: 'badge' | 'audit' | 'connect'
  /** The registry's fee in OKB, "0" while badges are free; undefined when it could not be read. */
  fee?: string
  open: boolean
  onClose: () => void
  onPick: (wallet: FoundWallet) => void
}

/** The wallet chooser: a modal dialog listing every wallet the browser offers, with the steps a badge takes. */
export function WalletPicker({ lang, mode = 'badge', fee, open, onClose, onPick }: WalletPickerProps) {
  const t = pick(lang)
  const ref = useRef<HTMLDialogElement>(null)
  const wallets = useWallets(open)
  const hasOkx = wallets.some((w) => w.rdns === OKX_RDNS)
  // Close this dialog before handing over: it holds the top layer, and OKX Connect's own modal must sit above the page.
  const choose = (w: FoundWallet): void => {
    ref.current?.close()
    onPick(w)
  }

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  // Load OKX Connect while the chooser is open, so a first tap on "OKX Wallet app" is not a silent wait for the SDK.
  useEffect(() => {
    if (open) warmOkxConnect(lang)
  }, [open, lang])

  return (
    <dialog
      ref={ref}
      className="wp"
      aria-labelledby="wp-h"
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop (the dialog element itself, outside the sheet) closes it.
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="wp__sheet">
        <header className="wp__head">
          <div>
            <h2 id="wp-h">{mode === 'audit' ? t('Choose a wallet to check', '选择要检查的钱包') : t('Choose a wallet', '选择钱包')}</h2>
            <p>
              {mode === 'connect'
                ? t(
                    'Connect to pay for deep checks with USD₮0 on X Layer. Nothing moves until you sign a payment.',
                    '连接后可用 X Layer 上的 USD₮0 支付深度检查。你签名确认之前不会转出任何资金。',
                  )
                : mode === 'audit'
                ? t(
                    'Read-only: Zhen reads your public address and opens the circuits you hold and processors you deployed.',
                    '只读查询：Zhen 读取你的公开地址，打开你持有的电路和部署的处理器，不会发送交易。',
                  )
                : t('Use the wallet that holds this circuit, or that deployed this processor.', '请使用持有这个电路、或部署这个处理器的钱包。')}
            </p>
          </div>
          <button type="button" className="wp__close" onClick={onClose} aria-label={t('Close', '关闭')}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <ul className="wp__list">
          {wallets.map((w) => (
            <li key={w.id}>
              <button type="button" className="wp__wallet" onClick={() => choose(w)}>
                <span className="wp__icon" aria-hidden="true">
                  {w.icon ? <img src={w.icon} alt="" width={28} height={28} /> : <span>{w.name.slice(0, 1)}</span>}
                </span>
                <span className="wp__name">{w.name}</span>
                <span className="wp__tag">{w.rdns === OKX_RDNS ? t('Recommended', '推荐') : t('Detected', '已检测到')}</span>
              </button>
            </li>
          ))}
          {!hasOkx ? (
            <li>
              <button
                type="button"
                className="wp__wallet"
                onClick={() => choose({ id: 'okx-connect', name: 'OKX Wallet app', rdns: OKX_RDNS, provider: okxAppProvider(lang), remote: true })}
              >
                <span className="wp__icon wp__icon--okx" aria-hidden="true">
                  <OkxMark />
                </span>
                <span className="wp__name">{t('OKX Wallet app', 'OKX Wallet 应用')}</span>
                <span className="wp__tag">{t('Phone or QR code', '手机或二维码')}</span>
              </button>
            </li>
          ) : null}
          {!hasOkx ? (
            <li>
              <a className="wp__wallet wp__wallet--get" href={OKX_DOWNLOAD} target="_blank" rel="noopener noreferrer">
                <span className="wp__icon wp__icon--okx" aria-hidden="true">
                  <OkxMark />
                </span>
                <span className="wp__name">{t('Get OKX Wallet', '获取 OKX Wallet')}</span>
                <span className="wp__tag">{t('Opens in a new tab', '在新标签页打开')}</span>
              </a>
            </li>
          ) : null}
        </ul>
        {wallets.length === 0 ? <p className="wp__none">{t('No wallet found in this browser.', '这个浏览器中没有找到钱包。')}</p> : null}

        <ol className="wp__steps" aria-label={t('What happens next', '接下来')}>
          {mode === 'connect' ? (
            <>
              <li>
                <b>1</b>
                {t('Connect OKX Wallet or browser wallet', '连接 OKX Wallet 或浏览器钱包')}
              </li>
              <li>
                <b>2</b>
                {t('Sign a $0.002 payment per deep check, no gas', '每次深度检查签名一笔 $0.002 付款，无需 gas')}
              </li>
            </>
          ) : mode === 'audit' ? (
            <>
              <li>
                <b>1</b>
                {t('Connect OKX Wallet or browser wallet', '连接 OKX Wallet 或浏览器钱包')}
              </li>
              <li>
                <b>2</b>
                {t('Inspect verdicts and badge eligibility', '查看检查结果与徽章资格')}
              </li>
            </>
          ) : (
            <>
              <li>
                <b>1</b>
                {t('Connect and switch to X Layer', '连接并切换到 X Layer')}
              </li>
              <li>
                <b>2</b>
                {t('Zhen signs today’s check', 'Zhen 签名今天的检查')}
              </li>
              <li>
                <b>3</b>
                {fee === '0'
                  ? t('You confirm, paying only gas', '你确认交易，只需支付 gas')
                  : fee
                    ? t(`You confirm ${fee} OKB plus gas`, `你确认 ${fee} OKB 加 gas`)
                    : t('You confirm in your wallet', '你在钱包中确认')}
              </li>
            </>
          )}
        </ol>
      </div>
    </dialog>
  )
}

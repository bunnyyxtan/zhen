'use client'

import { useEffect, useState } from 'react'
import { pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import { connectWallet, disconnectWallet, restoreWallet, shortAddress, useWalletSession } from '@/lib/wallet-session'
import { warmOkxConnect } from '@/lib/okx-connect'
import { WalletPicker, useWallets } from './WalletPicker'

/** Header control: "Connect wallet" while signed out, the short address with a disconnect button once connected. */
export function WalletChip({ lang }: { lang: Lang }) {
  const t = pick(lang)
  const session = useWalletSession()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const wallets = useWallets(true)

  useEffect(() => {
    restoreWallet(wallets)
  }, [wallets])

  if (session) {
    return (
      <span className="wchip wchip--on">
        <span className="wchip__dot" aria-hidden="true" />
        <span className="wchip__addr mono" title={session.address}>
          {shortAddress(session.address)}
        </span>
        <button type="button" className="wchip__x" onClick={disconnectWallet} aria-label={t('Disconnect wallet', '断开钱包')} title={t('Disconnect', '断开')}>
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </span>
    )
  }

  return (
    <>
      <button
        type="button"
        className="wchip"
        onPointerEnter={() => warmOkxConnect(lang)}
        onFocus={() => warmOkxConnect(lang)}
        onTouchStart={() => warmOkxConnect(lang)}
        onClick={() => setOpen(true)}
      >
        {t('Connect wallet', '连接钱包')}
      </button>
      {error ? <span className="wchip__err">{error}</span> : null}
      <WalletPicker
        lang={lang}
        mode="connect"
        open={open}
        onClose={() => setOpen(false)}
        onPick={(w) => {
          setOpen(false)
          setError('')
          connectWallet(w).catch(() => setError(t('Could not connect.', '连接失败。')))
        }}
      />
    </>
  )
}

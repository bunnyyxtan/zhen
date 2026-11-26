'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { EIP1193Provider } from 'viem'
import { localize, pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import { WalletPicker } from './WalletPicker'

interface Props {
  lang: Lang
  label?: readonly [string, string]
  variant?: 'primary' | 'secondary'
}

const CONNECT_TIMEOUT_MS = 60_000

/** Read-only 1-click wallet audit button: connects EIP-6963 or OKX Connect, reads address, opens /a/<address>. */
export function WalletAuditButton({ lang, label, variant = 'secondary' }: Props) {
  const t = pick(lang)
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function audit(eth: EIP1193Provider): Promise<void> {
    setError(undefined)
    setBusy(true)
    try {
      const timer = window.setTimeout(() => setBusy(false), CONNECT_TIMEOUT_MS)
      const req = eth.request({ method: 'eth_requestAccounts' }) as Promise<string[]>
      const timeout = new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error('timeout')), CONNECT_TIMEOUT_MS),
      )
      const accounts = await Promise.race([req, timeout]).finally(() => window.clearTimeout(timer))
      const addr = accounts?.[0]
      if (!addr || !/^0x[0-9a-fA-F]{40}$/.test(addr)) throw new Error('no account')
      router.push(localize(lang, `/a/${addr.toLowerCase()}`))
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (/timeout/i.test(msg)) setError(t('Your wallet did not answer in time.', '钱包没有及时回应。'))
      else if (/rejected|denied|4001/i.test(msg)) setError(t('Connection cancelled in the wallet.', '你在钱包中取消了连接。'))
      else setError(t('Could not read an address from that wallet.', '未能从该钱包读取地址。'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="wa">
      <button
        type="button"
        className={`btn btn--${variant}`}
        onClick={() => {
          setError(undefined)
          setOpen(true)
        }}
        disabled={busy}
      >
        {busy ? t('Connecting wallet…', '正在连接钱包…') : t(...(label ?? ['Check my wallet', '检查我的钱包']))}
      </button>
      {error ? (
        <p className="wa__err" role="alert">
          {error}
        </p>
      ) : null}
      <WalletPicker
        lang={lang}
        mode="audit"
        open={open}
        onClose={() => setOpen(false)}
        onPick={(w) => {
          setOpen(false)
          void audit(w.provider)
        }}
      />
    </div>
  )
}

'use client'

import { useState } from 'react'
import { pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'

interface GetAlertsButtonProps {
  lang: Lang
  targets: readonly string[]
  label?: readonly [string, string]
  className?: string
}

/** One-tap Telegram deep-link button backed by a short Redis start code (<= 64 chars). */
export function GetAlertsButton({
  lang,
  targets,
  label = ['Get alerts', '接收提醒'],
  className = 'btn btn--secondary',
}: GetAlertsButtonProps) {
  const t = pick(lang)
  const [busy, setBusy] = useState(false)
  const [fallbackCmd, setFallbackCmd] = useState<string | null>(null)

  async function openTelegram(): Promise<void> {
    if (targets.length === 0 || busy) return
    setBusy(true)
    setFallbackCmd(null)
    try {
      const res = await fetch('/api/v1/alerts/link', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ targets: targets.slice(0, 10) }),
      })
      const body = (await res.json()) as { ok: boolean; url?: string | null; command?: string }
      if (body.ok && body.url) {
        window.open(body.url, '_blank', 'noopener,noreferrer')
      } else if (body.ok && body.command) {
        setFallbackCmd(body.command)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={() => void openTelegram()} disabled={busy || targets.length === 0}>
        {busy ? t('Linking…', '正在生成…') : t(...label)}
      </button>
      {fallbackCmd ? (
        <span className="vp__note mono" title={t('Send this to the Zhen Telegram bot', '发送给 Zhen Telegram 机器人')}>
          {fallbackCmd}
        </span>
      ) : null}
    </>
  )
}

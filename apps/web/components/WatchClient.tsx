'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Heat, levelText } from '@/components/VerdictView'
import { readWatchlist, writeWatchlist } from '@/components/WatchButton'
import type { WatchEntry } from '@/components/WatchButton'
import { localize, pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import type { WatchReport } from '@/lib/watchlist'

const DEFAULT_SAMPLE: readonly WatchEntry[] = [
  { target: '80.2.323', label: 'FAB-Genisis #80 (GC-013 leader)' },
  { target: '1056.2.323', label: 'FAB-Genisis #1056 (GC-100 duplicate)' },
  { target: 'task:100', label: 'GC-100 PoD task' },
]

export function WatchClient({ lang }: { lang: Lang }) {
  const t = pick(lang)
  const l = (href: string) => localize(lang, href)
  const [entries, setEntries] = useState<WatchEntry[]>([])
  const [input, setInput] = useState('')
  const [report, setReport] = useState<WatchReport>()
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState<'rss' | 'json'>()

  const refresh = useCallback(async (list: readonly WatchEntry[]) => {
    if (list.length === 0) {
      setReport(undefined)
      return
    }
    setLoading(true)
    try {
      const q = list.map((e) => e.target).join(',')
      const res = await fetch(`/api/v1/watch?targets=${encodeURIComponent(q)}`)
      const body = (await res.json()) as { ok: boolean } & WatchReport
      if (body.ok) setReport(body)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const saved = readWatchlist()
    const initial = saved.length > 0 ? saved : [...DEFAULT_SAMPLE]
    if (saved.length === 0) writeWatchlist(initial)
    setEntries(initial)
    void refresh(initial)
  }, [refresh])

  function addTarget(e: React.FormEvent): void {
    e.preventDefault()
    const raw = input.trim()
    if (!raw) return
    const key = raw.toLowerCase()
    if (entries.some((x) => x.target.toLowerCase() === key)) {
      setInput('')
      return
    }
    const next = [{ target: raw, label: raw }, ...entries].slice(0, 20)
    writeWatchlist(next)
    setEntries(next)
    setInput('')
    void refresh(next)
  }

  function removeTarget(target: string): void {
    const next = entries.filter((x) => x.target.toLowerCase() !== target.toLowerCase())
    writeWatchlist(next)
    setEntries(next)
    void refresh(next)
  }

  const targetsQuery = useMemo(() => entries.map((e) => e.target).join(','), [entries])

  function copyFeed(kind: 'rss' | 'json'): void {
    if (!targetsQuery) return
    const url = `${window.location.origin}/api/v1/watch?targets=${encodeURIComponent(targetsQuery)}&format=${kind}`
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(kind)
      window.setTimeout(() => setCopied((c) => (c === kind ? undefined : c)), 2000)
    })
  }

  return (
    <>
      <section className="panel-app ck3" aria-label={t('Add to watchlist', '添加关注对象')}>
        <form onSubmit={addTarget} className="ck3__form">
          <label htmlFor="watch-q" className="ck3__label">
            {t('Watch a circuit, processor, wallet, or PoD task', '关注电路、处理器、钱包或 PoD 任务')}
          </label>
          <div className="ck3__row">
            <input
              id="watch-q"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('e.g. 80.2.323, task:100, address:0x..., or processor 0x...', '例如 80.2.323、task:100、address:0x... 或处理器地址')}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" className="btn btn--primary">
              {t('Add', '添加')}
            </button>
          </div>
        </form>
        {entries.length > 0 ? (
          <div className="ck3__wallet">
            <div>
              <p className="ck3__wallet-h">{t('Subscribe in Slack, Discord, Telegram, or any RSS reader', '在 Slack、Discord、Telegram 或 RSS 阅读器中订阅')}</p>
              <p className="ck3__wallet-note">
                {t(
                  'Your watchlist stays in this browser, and the live feed URL checks both the snapshot and the 60-second X Layer RPC delta.',
                  '关注列表保存在本地浏览器；订阅链接会同时检查快照与 60 秒 X Layer 链上增量。',
                )}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--secondary" onClick={() => copyFeed('rss')}>
                {copied === 'rss' ? t('Copied RSS URL', '已复制 RSS 链接') : t('Copy RSS feed', '复制 RSS 订阅')}
              </button>
              <button type="button" className="btn btn--secondary" onClick={() => copyFeed('json')}>
                {copied === 'json' ? t('Copied JSON URL', '已复制 JSON 链接') : t('Copy JSON feed', '复制 JSON 链接')}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {report && report.alerts.length > 0 ? (
        <section className="panel-app" aria-labelledby="alerts-h">
          <header className="panel-app__head">
            <h2 id="alerts-h">{t('Active alerts', '当前提醒')}</h2>
            <p>
              {report.liveHeadBlock
                ? t(
                    `Checked against snapshot block ${report.snapshotBlock.toLocaleString('en-US')} and live head ${report.liveHeadBlock.toLocaleString('en-US')}.`,
                    `已比对快照区块 ${report.snapshotBlock.toLocaleString('en-US')} 与链上最新区块 ${report.liveHeadBlock.toLocaleString('en-US')}。`,
                  )
                : t(`Checked at snapshot block ${report.snapshotBlock.toLocaleString('en-US')}.`, `检查于快照区块 ${report.snapshotBlock.toLocaleString('en-US')}。`)}
            </p>
          </header>
          <ul className="vd__list">
            {report.alerts.map((a) => (
              <li key={a.id} className="vd__row" data-sev={a.severity}>
                <span className="vd__sev">{a.severity === 'danger' ? t('Issue', '问题') : a.severity === 'caution' ? t('Check', '注意') : t('Note', '说明')}</span>
                <div>
                  <p className="vd__title">
                    <a href={l(a.href)}>{a.title}</a>
                  </p>
                  <p className="vd__detail">{a.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="panel-app panel-app--flush" aria-labelledby="watched-h">
        <header className="panel-app__head" style={{ padding: 'var(--s-4) var(--s-5) 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 id="watched-h">{t('Watched items', '关注列表')}</h2>
            <p>{loading ? t('Refreshing live state…', '正在刷新链上状态…') : t(`${entries.length} targets tracked`, `共关注 ${entries.length} 个对象`)}</p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={() => void refresh(entries)} disabled={loading || entries.length === 0}>
            {t('Refresh now', '立即刷新')}
          </button>
        </header>
        {entries.length === 0 ? (
          <p className="empty">{t('No items in your watchlist yet.', '关注列表还是空的。')}</p>
        ) : (
          <table className="tbl tbl--dir">
            <thead>
              <tr>
                <th scope="col">{t('Target', '对象')}</th>
                <th scope="col">{t('Status', '状态')}</th>
                <th scope="col">{t('Summary', '摘要')}</th>
                <th scope="col" className="num">{t('Action', '操作')}</th>
              </tr>
            </thead>
            <tbody>
              {(report?.items ?? entries.map((e) => ({ target: e.target, label: e.label, href: `/check?q=${encodeURIComponent(e.target)}`, level: 'clear' as const, summary: t('Loading…', '加载中…') }))).map(
                (item) => (
                  <tr key={item.target}>
                    <td className="td-head">
                      <a href={l(item.href)}>{item.label}</a>
                      <span className="tbl__sub mono">{item.target}</span>
                    </td>
                    <td data-label={t('Status', '状态')}>
                      <span className="heat-cell">
                        <Heat level={item.level} />
                        <span>{levelText(item.level, lang)}</span>
                      </span>
                    </td>
                    <td className="td-wide" data-label={t('Summary', '摘要')}>
                      {item.summary}
                    </td>
                    <td className="num" data-label={t('Action', '操作')}>
                      <button type="button" className="bdg__copy" onClick={() => removeTarget(item.target)}>
                        {t('Remove', '移除')}
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}

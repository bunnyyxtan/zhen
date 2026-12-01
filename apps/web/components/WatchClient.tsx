'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { VerdictLink } from '@/components/CheckSearch'
import { GetAlertsButton } from '@/components/GetAlertsButton'
import { WatchRowsSkeleton } from '@/components/VerdictSkeleton'
import { Heat, levelText } from '@/components/VerdictView'
import { readWatchlist, writeWatchlist } from '@/components/WatchButton'
import type { WatchEntry } from '@/components/WatchButton'
import { localize, pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'
import type { WatchReport } from '@/lib/watchlist'

const EXAMPLE_ENTRY: WatchEntry = {
  target: '80.2.323',
  label: 'FAB-Genisis #80',
}

const MAX_WATCHED = 20

/** The forms the watch API understands: a TapeOut name, 0x… (processor or wallet), 0x…#id, task:<id>, address:0x…, name:<text>. */
const VALID_TARGET = [/^\d{1,10}\.2\.\d{1,6}$/, /^0x[0-9a-fA-F]{40}(?:\s*#\s*\d{1,10})?$/, /^task:\d{1,10}$/i, /^address:0x[0-9a-fA-F]{40}$/i, /^name:.{2,80}$/i]

export function WatchClient({ lang }: { lang: Lang }) {
  const t = pick(lang)
  const l = (href: string) => localize(lang, href)
  const [entries, setEntries] = useState<WatchEntry[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [input, setInput] = useState('')
  const [report, setReport] = useState<WatchReport>()
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState<'rss' | 'json'>()
  const [notice, setNotice] = useState('')
  const [choices, setChoices] = useState<readonly { target: string; label: string; sub: string }[]>([])
  const [checking, setChecking] = useState(false)
  // Every circuit has one canonical spelling, 0x<processor>#<id>, whichever way it was typed (1056.2.323, 0x…#1056, a pick).
  const canon = useRef<Record<string, string>>({})
  const plainKey = (target: string): string => target.toLowerCase().replace(/\s*#\s*/, '#')
  const keyOf = (target: string): string => canon.current[target.toLowerCase()] ?? plainKey(target)
  const canonicalize = useCallback(async (targets: readonly string[]): Promise<void> => {
    const need = targets.filter((x) => /^\d{1,10}\.2\.\d{1,6}$/.test(x) && !(x.toLowerCase() in canon.current))
    if (need.length === 0) return
    try {
      const res = await fetch(`/api/v1/search?targets=${encodeURIComponent(need.join(','))}`, { signal: AbortSignal.timeout(6000) })
      const body = (await res.json()) as { ok: boolean; map?: Record<string, string> }
      if (body.ok && body.map) canon.current = { ...canon.current, ...body.map }
    } catch {
      // Without the answer the plain spelling is used; the next add tries again.
    }
  }, [])
  const [refreshFailed, setRefreshFailed] = useState(false)

  const refresh = useCallback(async (list: readonly WatchEntry[]) => {
    if (list.length === 0) {
      setReport(undefined)
      return
    }
    setLoading(true)
    try {
      // Only targets the API understands are sent, so one odd entry can never fail the whole refresh.
      const q = list
        .map((e) => e.target)
        .filter((x) => VALID_TARGET.some((re) => re.test(x)))
        .join(',')
      if (!q) {
        setReport(undefined)
        return
      }
      const res = await fetch(`/api/v1/watch?targets=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(15_000) })
      const body = (await res.json()) as { ok: boolean } & WatchReport
      if (body.ok) {
        setReport(body)
        setRefreshFailed(false)
      } else {
        setRefreshFailed(true)
      }
    } catch {
      setRefreshFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const stored = readWatchlist()
    // Entries saved by an older version (garbage, a bare #1056) are dropped now, with a line saying so.
    const saved = stored.filter((e) => e && typeof e.target === 'string' && VALID_TARGET.some((re) => re.test(e.target.trim())))
    if (saved.length !== stored.length) {
      writeWatchlist(saved)
      setNotice(
        lang === 'zh'
          ? `已从关注列表移除 ${stored.length - saved.length} 个无法关注的旧条目。`
          : `Removed ${stored.length - saved.length} saved ${stored.length - saved.length === 1 ? 'item' : 'items'} Zhen cannot watch.`,
      )
    }
    setEntries(saved)
    setHydrated(true)
    if (saved.length > 0) void refresh(saved)
    // Two spellings of one circuit saved by an older version are merged into the first.
    void (async () => {
      await canonicalize(saved.map((e) => e.target))
      const seen = new Set<string>()
      const kept = saved.filter((e) => {
        const key = keyOf(e.target)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      if (kept.length !== saved.length) {
        writeWatchlist(kept)
        setEntries(kept)
        setNotice(lang === 'zh' ? `已合并 ${saved.length - kept.length} 个重复的关注对象。` : `Merged ${saved.length - kept.length} duplicate ${saved.length - kept.length === 1 ? 'entry' : 'entries'} of the same circuit.`)
        void refresh(kept)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, lang, canonicalize])

  /** Adds one entry, or says in words why not. True when it was added. */
  async function pushEntry(entry: WatchEntry): Promise<boolean> {
    await canonicalize([entry.target, ...entries.map((x) => x.target)])
    const key = keyOf(entry.target)
    if (entries.some((x) => keyOf(x.target) === key)) {
      setNotice(t('That is already on your watchlist.', '这个对象已经在关注列表里了。'))
      return false
    }
    if (entries.length >= MAX_WATCHED) {
      setNotice(t(`Your watchlist is full (${MAX_WATCHED}). Remove one to add another.`, `关注列表已满（${MAX_WATCHED} 个）。请先移除一个。`))
      return false
    }
    const next = [entry, ...entries]
    writeWatchlist(next)
    setEntries(next)
    setNotice('')
    void refresh(next)
    return true
  }

  async function addTarget(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    const raw = input.trim()
    if (!raw) {
      setNotice(t('Type something to watch, for example 80.2.323.', '请输入要关注的对象，例如 80.2.323。'))
      return
    }
    setChoices([])
    if (!VALID_TARGET.some((re) => re.test(raw))) {
      void resolveLoose(raw)
      return
    }
    if (await pushEntry({ target: raw.replace(/\s*#\s*/, '#'), label: raw })) setInput('')
  }

  /** Anything that is not already a plain target (1056, #1056, a processor name, a pasted link) goes through the check box's search. */
  async function resolveLoose(raw: string): Promise<void> {
    setChecking(true)
    setNotice('')
    try {
      const res = await fetch(`/api/v1/search?q=${encodeURIComponent(raw)}`, { signal: AbortSignal.timeout(6000) })
      const body = (await res.json()) as
        | { ok: true; kind: 'target'; target: string; label: string }
        | { ok: true; kind: 'pick'; title: string; options: { target: string; label: string; sub: string }[] }
        | { ok: true; kind: 'error'; message: string }
        | { ok: false; error: string }
      if (!body.ok) throw new Error(body.error)
      if (body.kind === 'target') {
        if (await pushEntry({ target: body.target, label: raw })) setInput('')
      } else if (body.kind === 'pick' && body.options.length > 0) {
        setChoices(body.options)
        setNotice(t('That matches more than one. Pick one to watch:', '匹配到多个对象，请选择要关注的一个：'))
      } else {
        setNotice(
          t(
            `"${raw.slice(0, 40)}" is not something Zhen can watch. Use a TapeOut name like 80.2.323, task:100, address:0x…, a processor name, or a processor 0x… address.`,
            `“${raw.slice(0, 40)}”无法关注。请使用 TapeOut 名称（如 80.2.323）、task:100、address:0x…、处理器名称或处理器 0x… 地址。`,
          ),
        )
      }
    } catch {
      setNotice(t('Could not check that just now. Try again, or use a name like 80.2.323.', '暂时无法确认，请再试一次，或使用 80.2.323 这样的名称。'))
    } finally {
      setChecking(false)
    }
  }

  function removeTarget(target: string): void {
    const next = entries.filter((x) => x.target.toLowerCase() !== target.toLowerCase())
    writeWatchlist(next)
    setEntries(next)
    setNotice('')
    if (next.length === 0) setReport(undefined)
    else void refresh(next)
  }

  // One row per saved entry, so the count above and the rows always agree and Remove acts on the saved target.
  const rows = entries.map((e, i) => {
    const hit = report && report.items.length === entries.length ? report.items[i] : report?.items.find((x) => x.target.toLowerCase() === e.target.toLowerCase())
    return hit
      ? { ...hit, target: e.target }
      : { target: e.target, label: e.label, href: `/check?q=${encodeURIComponent(e.target)}`, level: 'clear' as const, summary: loading ? t('Checking…', '检查中…') : '—' }
  })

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
              onChange={(e) => {
                setInput(e.target.value)
                if (notice) setNotice('')
              }}
              aria-invalid={notice ? true : undefined}
              placeholder={t('e.g. 80.2.323, task:100, address:0x..., or processor 0x...', '例如 80.2.323、task:100、address:0x... 或处理器地址')}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" className="btn btn--primary" disabled={checking}>
              {checking ? t('Checking…', '检查中…') : t('Add', '添加')}
            </button>
          </div>
          {notice ? (
            <p role="alert" className="ck3__error">
              {notice}
            </p>
          ) : null}
          {choices.length > 0 ? (
            <ul className="ck3__picks" style={{ listStyle: 'none', padding: 0 }}>
              {choices.map((o) => (
                <li key={o.target}>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => {
                      void pushEntry({ target: o.target, label: o.label }).then((added) => {
                        if (added) {
                          setChoices([])
                          setInput('')
                        }
                      })
                    }}
                  >
                    {o.label} <span className="mono">{o.sub}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </form>
        {entries.length > 0 ? (
          <div className="ck3__wallet">
            <div>
              <p className="ck3__wallet-h">{t('Subscribe in Slack, Discord, Telegram, or any RSS reader', '在 Slack、Discord、Telegram 或 RSS 阅读器中订阅')}</p>
              <p className="ck3__wallet-note">
                {t(
                  'Your watchlist stays in this browser. Feed requests check the snapshot (refreshed manually during the hackathon) plus live X Layer RPC state; Telegram and webhook alerts go out within about 5 minutes.',
                  '关注列表保存在本地浏览器。订阅链接会结合黑客松期间手动刷新的快照与实时 X Layer RPC 状态检查；Telegram 与 Webhook 提醒约 5 分钟内送达。',
                )}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap', alignItems: 'center' }}>
              <GetAlertsButton
                lang={lang}
                targets={entries.slice(0, 10).map((e) => e.target)}
                label={['Send my watchlist to Telegram', '同步关注列表到 Telegram']}
                className="btn btn--primary"
              />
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
                    <VerdictLink href={l(a.href)}>{a.title}</VerdictLink>
                  </p>
                  <p className="vd__detail">{a.why ?? a.detail}</p>
                  {a.left && a.right ? (
                    <p className="vd__detail mono" style={{ marginTop: 'var(--s-1)', fontSize: '0.85em' }}>
                      {t('Watched', '关注')}: <VerdictLink href={l(a.left.href)}>{a.left.label}</VerdictLink> ({a.left.ref} · {a.left.metric})
                      {' | '}
                      {t('Flagged', '触发')}: <VerdictLink href={l(a.right.href)}>{a.right.label}</VerdictLink> ({a.right.ref} · {a.right.metric})
                    </p>
                  ) : null}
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
            <p>
              {!hydrated
                ? t('Reading browser watchlist…', '正在读取本地关注列表…')
                : loading
                  ? t('Refreshing live state…', '正在刷新链上状态…')
                  : refreshFailed
                    ? t('Could not refresh just now. The list below is your saved watchlist.', '暂时无法刷新，下面是你保存的关注列表。')
                    : t(`${entries.length} ${entries.length === 1 ? 'target' : 'targets'} tracked`, `共关注 ${entries.length} 个对象`)}
            </p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={() => void refresh(entries)} disabled={loading || entries.length === 0}>
            {t('Refresh now', '立即刷新')}
          </button>
        </header>
        {!hydrated ? (
          <WatchRowsSkeleton rows={2} />
        ) : entries.length === 0 ? (
          <div className="watch-empty">
            <p className="watch-empty__title">{t('Your watchlist is empty.', '你的关注列表还是空的。')}</p>
            <p className="watch-empty__note">
              {t(
                'Add a circuit name, processor address, wallet, or PoD task above, or tap + Watch on any verdict page. Try one real circuit to see live checks:',
                '在上方输入电路名称、处理器地址、钱包或 PoD 任务，或在任意结果页点击“+ 关注”。也可以添加一个真实电路体验实时检查：',
              )}
            </p>
            <button type="button" className="btn btn--secondary" onClick={() => void pushEntry(EXAMPLE_ENTRY)}>
              {t('+ Watch example: FAB-Genisis #80 (80.2.323)', '+ 添加示例：FAB-Genisis #80 (80.2.323)')}
            </button>
          </div>
        ) : loading && !report ? (
          <WatchRowsSkeleton rows={Math.max(1, entries.length)} />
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
              {rows.map(
                (item) => (
                  <tr key={item.target}>
                    <td className="td-head">
                      <VerdictLink href={l(item.href)}>{item.label}</VerdictLink>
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
      <section className="panel-app" aria-labelledby="wh-h">
        <header className="panel-app__head">
          <h2 id="wh-h">{t('Telegram, Signed Webhooks & Fair Limits', 'Telegram、签名 Webhook 与免费额度')}</h2>
          <p>
            {t(
              'Free tier: 10 watches per Telegram chat (supports /watch 1056.2.323, /watch 0x..., /watch "name", /unwatch, /clear, /quiet, /digest, /lang, /test) and 3 signed webhooks per address, checked about every 5 minutes. Pro alerts coming soon.',
              '免费额度：每个 Telegram 会话最多 10 个关注对象（支持 /watch 1056.2.323、/watch 0x...、/watch "名称"、/unwatch、/clear、/quiet、/digest、/lang、/test），每个地址最多 3 个签名 Webhook，约每 5 分钟检查一次。Pro alerts coming soon（高级提醒即将推出）。',
            )}
          </p>
        </header>
        <p className="ck3__wallet-note" style={{ marginTop: 'var(--s-2)' }}>
          {t('Builders & agents can register EIP-712 signed webhooks via ', '开发者与 AI 代理可通过 ')}
          <code>POST /api/v1/webhooks</code>
          {t(' and verify ', ' 注册 EIP-712 签名 Webhook，并使用 ')}
          <code>X-Zhen-Signature</code>
          {t(' against Zhen’s signer. ', ' 验签。')}
          <a href={l('/docs/api')}>{t('Read webhook docs', '查看 Webhook 文档')}</a>
          {' · '}
          <a href={l('/status')}>{t('Check alert status', '查看运行状态')}</a>
        </p>
      </section>
    </>
  )
}

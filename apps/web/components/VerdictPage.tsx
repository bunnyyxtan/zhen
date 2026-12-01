import Link from 'next/link'
import type { ReactNode } from 'react'
import { toAnchorVerdict, verifyVerdict } from '@zhen/core'
import type { Finding, Verdict } from '@zhen/indexer'
import { anchorConfig, anchorForVerdict } from '@/lib/anchor-chain'
import { pick, localize } from '@/lib/lang'
import type { Lang, T } from '@/lib/lang'
import { fmt, indexStats } from '@/lib/stats'
import { SEVERITY, area, findingText, miningNote, verdictHeadline } from './VerdictView'
import { CopyIcon } from './CopyIcon'
import { DeepCheckButton } from './DeepCheckButton'
import { DeepReceipt } from './DeepReceipt'
import { VerifyBanner, VerifyPanel, VerifyScope } from './VerifyPanel'
import type { VerifyResultState } from './VerifyPanel'

export interface Crumb {
  readonly label: string
  readonly href?: string
}

export interface Fact {
  readonly label: string
  readonly value: ReactNode
}

interface VerdictPageProps {
  crumbs: readonly Crumb[]
  title: string
  sub: string
  facts: readonly Fact[]
  /** Heading of the facts panel, e.g. "This circuit". */
  factsTitle?: string
  /** The public verdict, or a sentence saying why there is none yet. */
  verdict: Verdict | string
  apiHref: string
  lang: Lang
  /** Shown under the facts in the side column (the seller badge). */
  badge?: ReactNode
  /** Optional header action rendered beside Verdict as JSON / Check another. */
  action?: ReactNode
  children?: ReactNode
}

/** Heat step of each level on the five-step scale; 0 when there is no verdict yet. */
const STEP: Record<Verdict['level'], number> = { clear: 1, caution: 3, danger: 5 }

/** The reading's gauge: five rising columns, lit up to the verdict's step in the heat colours. */
function Gauge({ step }: { step: number }) {
  return (
    <span className="vx-gauge" data-step={step} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} data-on={i <= step || undefined} />
      ))}
    </span>
  )
}

function tally(findings: readonly Finding[], t: T): string {
  const n = { danger: 0, caution: 0, info: 0 }
  for (const f of findings) n[f.severity] += 1
  const part = (k: number, one: string, many: string, zh: string): string => (k ? t(`${k} ${k === 1 ? one : many}`, `${k} 条${zh}`) : '')
  return [part(n.danger, 'issue', 'issues', '问题'), part(n.caution, 'heads-up', 'heads-ups', '注意'), part(n.info, 'note', 'notes', '说明')]
    .filter(Boolean)
    .join(t(' · ', ' · '))
}

/** One plain line for a newcomer: what the level means for a buyer. */
function meaning(level: Verdict['level'], t: T): string {
  if (level === 'danger') return t('What this means for you: do not pay until you understand the issues below.', '这对你意味着：弄清下面的问题之前，先不要付款。')
  if (level === 'caution') return t('What this means for you: look before you buy. The heads-ups below may or may not matter to you.', '这对你意味着：买之前先看看。下面的注意事项不一定都和你有关。')
  return t('What this means for you: nothing wrong found. Any notes below are context, not warnings.', '这对你意味着：没有发现问题。下面的说明只是背景，不是警告。')
}

/** The verdict as the page's centrepiece: the gauge and level, the findings in order of weight, then where it was read. */
function Reading({ verdict, lang }: { verdict: Verdict | string; lang: Lang }) {
  const t = pick(lang)
  if (typeof verdict === 'string') {
    return (
      <article className="vx-reading" data-level="none" aria-label={t('Check result', '检查结果')}>
        <header className="vx-reading__head">
          <Gauge step={0} />
          <div className="vx-reading__said">
            <p className="vx-reading__eyebrow">{t('Zhen’s reading', 'Zhen 的读数')}</p>
            <p className="vx-reading__level">{t('Not in the index yet', '还不在索引中')}</p>
            <p className="vx-reading__tally" role="status">
              {t(verdict, `索引中还没有它。当前快照读取于 X Layer 区块 ${fmt(indexStats().block)}；之后创建的内容会在下次刷新时出现。`)}
            </p>
          </div>
        </header>
      </article>
    )
  }
  return (
    <article className="vx-reading" data-level={verdict.level} aria-label={t('Check result', '检查结果')}>
      <header className="vx-reading__head">
        <Gauge step={STEP[verdict.level]} />
        <div className="vx-reading__said">
          <p className="vx-reading__eyebrow">{t('Zhen’s reading', 'Zhen 的读数')}</p>
          <p className="vx-reading__level">{verdictHeadline(verdict, lang)}</p>
          <p className="vx-reading__tally">{tally(verdict.findings, t)}</p>
          <p className="vx-reading__means">{meaning(verdict.level, t)}</p>
          {miningNote(verdict, lang) ? (
            <p className="vx-reading__mining">
              <span className="badge-tag">{t('Mining', '挖矿')}</span> {miningNote(verdict, lang)}
            </p>
          ) : null}
          <VerifyBanner lang={lang} />
        </div>
      </header>
      <ol className="vx-findings">
        {verdict.findings.length === 0 ? (
          <li className="vx-finding vx-finding--none">
            <span className="vx-finding__sev">{t('None', '无')}</span>
            <p className="vx-finding__detail">{t('These checks left nothing to list for it.', '这些检查没有需要列出的内容。')}</p>
          </li>
        ) : null}
        {verdict.findings.map((f) => (
          <li key={f.code} className="vx-finding" data-sev={f.severity}>
            <span className="vx-finding__sev">{t(...SEVERITY[f.severity])}</span>
            <div className="vx-finding__body">
              <p className="vx-finding__area">{t(...area(f.code))}</p>
              <p className="vx-finding__title">{findingText(f.title, lang)}</p>
              <p className="vx-finding__detail">{findingText(f.detail, lang)}</p>
            </div>
          </li>
        ))}
      </ol>
      <footer className="vx-reading__foot">
        <span>
          {t('Read from X Layer at block', '读取自 X Layer 区块')} <b>{fmt(verdict.checkedAtBlock)}</b>
          {' · '}
          {t('Scope: public X Layer state only; unrevealed FabX commitments cannot be checked.', '范围：仅限 X Layer 公开链上状态；未公开的 FabX 密封提交无法检查。')}
        </span>
      </footer>
    </article>
  )
}

/** One subject's page: what it is, Zhen's reading of it, the facts behind it, and related records under it. */
export async function VerdictPage({ crumbs, title, sub, facts, factsTitle, verdict, apiHref, lang, badge, action, children }: VerdictPageProps) {
  const t = pick(lang)
  // Anchor status is read on the server, so the banner and the panel arrive already showing the result (no "Checking…").
  const deepHref = apiHref.replace('/api/v1/check', '/api/v1/deep-check')
  const cfg = anchorConfig()
  const anchored = cfg && typeof verdict !== 'string' && verdict.subject.kind !== 'netlist' ? await anchorForVerdict(verdict) : undefined
  const initial: VerifyResultState | undefined =
    anchored && typeof verdict !== 'string' && anchored.anchor.anchored && verifyVerdict(toAnchorVerdict(verdict), anchored.proof).ok
      ? { kind: 'ok', snapshotBlock: anchored.anchor.snapshotBlock, txHash: anchored.anchor.txHash ?? null, explorer: anchored.anchor.explorer }
      : undefined
  return (
    <>
      <section className="vx" aria-labelledby="vp-h">
        <nav className="vx__crumbs" aria-label={t('Breadcrumb', '位置')}>
          <ol>
            {crumbs.map((c, i) => (
              <li key={`${i}-${c.label}`}>
                {c.href ? <a href={localize(lang, c.href)}>{c.label}</a> : <span aria-current="page">{c.label}</span>}
              </li>
            ))}
          </ol>
        </nav>
        <header className="vx__head">
          <div className="vx__title">
            <h1 id="vp-h">{title}</h1>
            <p className="vx__sub">{sub}</p>
          </div>
          <div className="vx__actions">
            {action}
            {typeof verdict === 'string' ? null : <DeepCheckButton lang={lang} href={deepHref} />}
            <a className="link" href={apiHref}>
              {t('Verdict as JSON', '结果 JSON')}
            </a>
            <Link className="btn btn--secondary" href={localize(lang, '/check')} prefetch={false}>
              {t('Check another', '检查另一个')}
            </Link>
          </div>
        </header>
        <VerifyScope initial={initial} key={typeof verdict === 'string' ? verdict : verdict.verdictHash}>
          <div className="vx-sheet">
            <Reading verdict={verdict} lang={lang} />
            <aside className="vx-sheet__side" aria-label={t('Details', '详情')}>
              <section className="vx-panel" aria-labelledby="vx-facts-h">
                <h2 id="vx-facts-h" className="vx-panel__h">
                  {factsTitle ?? t('On X Layer', '链上信息')}
                </h2>
                <dl className="vx-facts">
                  {facts.map((f) => (
                    <div key={f.label}>
                      <dt>{f.label}</dt>
                      <dd>{f.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <DeepReceipt lang={lang} id={deepHref} />
              {badge}
              {cfg && anchored && typeof verdict !== 'string' ? (<VerifyPanel lang={lang} verdict={toAnchorVerdict(verdict)} proof={anchored.proof} anchor={anchored.anchor} rpcUrl={cfg.publicRpcUrl} engineHash={verdict.verdictHash} />) : null}
            </aside>
          </div>
        </VerifyScope>
      </section>
      {children}
    </>
  )
}

export interface ListRow {
  readonly key: string
  readonly href: string
  readonly label: string
  readonly sub: string
  readonly tag?: string
}

/** A list of related records (circuits of a processor, holders of a netlist), each linking to its own page. */
/** `wide` gives long labels (a processor name with a circuit number) the room to show in full. */
export function RecordList({ id, title, note, rows, pager, lang, wide }: { id: string; title: string; note: string; rows: readonly ListRow[]; pager?: ReactNode; lang: Lang; wide?: boolean }) {
  return (
    <section className="vx-more" aria-labelledby={id}>
      <div className="vx-more__head">
        <h2 id={id}>{title}</h2>
        <p>{note}</p>
      </div>
      <ul className={wide ? 'vx-list vx-list--wide' : 'vx-list'}>
        {rows.map((r) => (
          <li key={r.key}>
            <a href={localize(lang, r.href)}>
              <span className="vx-list__label">{r.label}</span>
              <span className="vx-list__sub">{r.sub}</span>
              <span className="vx-list__tag" data-on={r.tag ? true : undefined}>
                {r.tag ?? ''}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {pager}
    </section>
  )
}

/** Previous / next links for a paged list; `total` is the record count. */
export function Pager({ base, page, total, size, lang }: { base: string; page: number; total: number; size: number; lang: Lang }) {
  const t = pick(lang)
  const last = Math.max(1, Math.ceil(total / size))
  if (last === 1) return null
  const to = localize(lang, base)
  const sep = to.includes('?') ? '&' : '?'
  // A page number past the end (an old link, a typed ?page=11) says so and points at the real last page.
  if (page > last) {
    return (
      <nav className="vp__pager" aria-label={t('Pages', '分页')}>
        <span />
        <span>
          {t(`There is no page ${page}. `, `没有第 ${page} 页。`)}
          <a href={`${to}${sep}page=${last}`}>{t(`Go to page ${last} of ${last}`, `前往第 ${last} / ${last} 页`)}</a>
        </span>
        <span />
      </nav>
    )
  }
  return (
    <nav className="vp__pager" aria-label={t('Pages', '分页')}>
      {page > 1 ? <a href={`${to}${sep}page=${page - 1}`}>{t('Previous', '上一页')}</a> : <span />}
      <span>{t(`Page ${page} of ${last}`, `第 ${page} / ${last} 页`)}</span>
      {page < last ? <a href={`${to}${sep}page=${page + 1}`}>{t('Next', '下一页')}</a> : <span />}
    </nav>
  )
}

const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

/** An address shown short, linking to its page in the app (or to href), with the full value on hover. */
export function Addr({ value, href, lang }: { value: string; href?: string; lang: Lang }) {
  const to = localize(lang, href ?? `/a/${value.toLowerCase()}`)
  return (
    <>
      <a className="vp__addr" href={to} title={value}>
        {short(value)}
      </a>
      <CopyIcon value={value} />
    </>
  )
}

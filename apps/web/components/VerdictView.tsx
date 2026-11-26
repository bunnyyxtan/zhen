import type { Finding, Verdict } from '@zhen/indexer'
import { findingZh } from '@/lib/findings-zh'
import { pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'

/** Never "safe": the clear level only says these checks found nothing. */
const LEVEL: Record<Verdict['level'], readonly [string, string]> = {
  danger: ['Issues found', '发现问题'],
  caution: ['Worth a closer look', '值得细看'],
  clear: ['No issues found in these checks', '这些检查没有发现问题'],
}

export const levelText = (level: Verdict['level'], lang: Lang): string => pick(lang)(...LEVEL[level])

/** How hot a verdict is on the five-step heat scale (the page's signature detail). */
const HEAT: Record<Verdict['level'], number> = { danger: 5, caution: 3, clear: 1 }

export function Heat({ level }: { level: Verdict['level'] }) {
  return (
    <span className="heat" data-n={HEAT[level]} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

export const SEVERITY: Record<Finding['severity'], readonly [string, string]> = { danger: ['Issue', '问题'], caution: ['Check', '注意'], info: ['Note', '说明'] }

export function area(code: string): readonly [string, string] {
  if (code.startsWith('POD_')) return ['Mining', '挖矿']
  if (code === 'SAME_FUNCTION') return ['Logic', '逻辑']
  if (code === 'NO_MATCH') return ['Index', '索引']
  if (/PROCESSOR|NAME|IMPERSON|DEPLOYER|NO_CIRCUITS/.test(code)) return ['Processor', '处理器']
  return ['Provenance', '溯源']
}

export function subjectLabel(v: Verdict, lang: Lang): string {
  const t = pick(lang)
  const s = v.subject
  const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`
  if (s.kind === 'circuit') return `${short(s.processor)} · ${t('circuit', '电路')} #${s.id}`
  if (s.kind === 'processor') return `${t('Processor', '处理器')} ${short(s.address)}`
  return `${t('Netlist', '网表')} ${short(s.netlistId)}`
}

/** A finding's title or detail in the page's language; English when there is no translation. */
export const findingText = (text: string, lang: Lang): string => (lang === 'zh' ? (findingZh(text) ?? text) : text)

interface VerdictViewProps {
  verdict: Verdict
  lang: Lang
  title?: string
}

/** One verdict: subject, level, the findings in order of weight, and the block it was read at. */
export function VerdictView({ verdict, lang, title }: VerdictViewProps) {
  const t = pick(lang)
  return (
    <article className="vd" data-level={verdict.level} aria-label={t('Check result', '检查结果')}>
      <header className="vd__head">
        <div className="vd__subject">
          {title ? <strong>{title}</strong> : null}
          <span>{subjectLabel(verdict, lang)}</span>
        </div>
        <span className="vd__level" data-level={verdict.level}>
          <Heat level={verdict.level} />
          {levelText(verdict.level, lang)}
        </span>
      </header>
      <ul className="vd__list">
        {verdict.findings.map((f, i) => (
          <li key={f.code} className="vd__row" data-sev={f.severity} style={{ '--i': i } as React.CSSProperties}>
            <span className="vd__sev">{t(...SEVERITY[f.severity])}</span>
            <div>
              <p className="vd__title">
                <span className="vd__area">{t(...area(f.code))}</span>
                {findingText(f.title, lang)}
              </p>
              <p className="vd__detail">{findingText(f.detail, lang)}</p>
            </div>
          </li>
        ))}
      </ul>
      <footer className="vd__foot">
        <span>
          {t('X Layer block', 'X Layer 区块')} {verdict.checkedAtBlock.toLocaleString('en-US')}
          {' · '}
          {t('Public state only; sealed FabX commits unseen', '仅限公开链上状态；未公开的 FabX 密封提交不可见')}
        </span>
        <span title={verdict.verdictHash}>
          {t('Verdict', '结果哈希')} {verdict.verdictHash.slice(0, 10)}…{verdict.verdictHash.slice(-6)}
        </span>
      </footer>
    </article>
  )
}

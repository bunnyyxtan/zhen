import type { Finding, Verdict } from '@zhen/indexer'

/** Never "safe": the clear level only says these checks found nothing. */
export const LEVEL_TEXT: Record<Verdict['level'], string> = {
  danger: 'Issues found',
  caution: 'Worth a closer look',
  clear: 'No issues found in these checks',
}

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

const SEVERITY_TEXT: Record<Finding['severity'], string> = { danger: 'Issue', caution: 'Check', info: 'Note' }

export function area(code: string): string {
  if (code.startsWith('POD_')) return 'Mining'
  if (code === 'SAME_FUNCTION') return 'Logic'
  if (code === 'NO_MATCH') return 'Index'
  if (/PROCESSOR|NAME|IMPERSON|DEPLOYER|NO_CIRCUITS/.test(code)) return 'Processor'
  return 'Copies'
}

export function subjectLabel(v: Verdict): string {
  const s = v.subject
  const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`
  if (s.kind === 'circuit') return `${short(s.processor)} · circuit #${s.id}`
  if (s.kind === 'processor') return `Processor ${short(s.address)}`
  return `Netlist ${short(s.netlistId)}`
}

interface VerdictViewProps {
  verdict: Verdict
  title?: string
}

/** One verdict: subject, level, the findings in order of weight, and the block it was read at. */
export function VerdictView({ verdict, title }: VerdictViewProps) {
  return (
    <article className="vd" data-level={verdict.level} aria-label="Check result">
      <header className="vd__head">
        <div className="vd__subject">
          {title ? <strong>{title}</strong> : null}
          <span>{subjectLabel(verdict)}</span>
        </div>
        <span className="vd__level" data-level={verdict.level}>
          <Heat level={verdict.level} />
          {LEVEL_TEXT[verdict.level]}
        </span>
      </header>
      <ul className="vd__list">
        {verdict.findings.map((f, i) => (
          <li key={f.code} className="vd__row" data-sev={f.severity} style={{ '--i': i } as React.CSSProperties}>
            <span className="vd__sev">{SEVERITY_TEXT[f.severity]}</span>
            <div>
              <p className="vd__title">
                <span className="vd__area">{area(f.code)}</span>
                {f.title}
              </p>
              <p className="vd__detail">{f.detail}</p>
            </div>
          </li>
        ))}
      </ul>
      <footer className="vd__foot">
        <span>X Layer block {verdict.checkedAtBlock.toLocaleString('en-US')}</span>
        <span title={verdict.verdictHash}>
          Verdict {verdict.verdictHash.slice(0, 10)}…{verdict.verdictHash.slice(-6)}
        </span>
      </footer>
    </article>
  )
}

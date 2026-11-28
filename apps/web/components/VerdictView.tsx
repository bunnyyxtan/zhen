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

const shortAddr = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`
const fmtNum = (n: number): string => n.toLocaleString('en-US')

/** Concise factual reason for an amber (caution) verdict so two caution readings never look identical. */
function cautionReason(verdict: Verdict, lang: Lang): string | undefined {
  const f = verdict.findings.find((x) => x.severity === 'caution')
  if (!f) return undefined
  const t = pick(lang)
  const d = f.data

  // Processor findings come last, so reaching one here means the circuit's own checks found nothing.
  if (verdict.subject.kind === 'circuit' && /^(NAME_|IMPERSONATES)/.test(f.code)) {
    return t('the processor it was taped on has a name issue; the circuit itself has none', '所在处理器存在名称问题；电路本身没有问题')
  }

  if (f.code === 'DUPLICATE') {
    const originProc = typeof d.originProcessor === 'string' ? d.originProcessor : undefined
    const originId = typeof d.originId === 'number' ? d.originId : undefined
    const sameProc = verdict.subject.kind === 'circuit' && originProc?.toLowerCase() === verdict.subject.processor.toLowerCase()
    if (originId != null && sameProc) {
      return t(`same bytes as circuit #${fmtNum(originId)}, taped out earlier`, `与更早流片的电路 #${fmtNum(originId)} 字节相同`)
    }
    if (originId != null && originProc) {
      return t(
        `same bytes as ${shortAddr(originProc)} #${fmtNum(originId)}, taped out earlier`,
        `与更早流片的 ${shortAddr(originProc)} #${fmtNum(originId)} 字节相同`,
      )
    }
    return t('same bytes as an earlier circuit', '与更早流片的电路字节相同')
  }

  if (f.code === 'ALREADY_TAPED_OUT') {
    const originProc = typeof d.originProcessor === 'string' ? d.originProcessor : undefined
    const originId = typeof d.originId === 'number' ? d.originId : undefined
    if (originProc && originId != null) {
      return t(
        `same bytes already taped out (${shortAddr(originProc)} #${fmtNum(originId)})`,
        `相同字节已在链上流片（${shortAddr(originProc)} #${fmtNum(originId)}）`,
      )
    }
    return t('same bytes already taped out on X Layer', '相同字节已在 X Layer 流片')
  }

  if (f.code === 'POD_NOT_BEST') {
    const task = typeof d.task === 'string' ? d.task : undefined
    const rank = typeof d.rank === 'number' ? d.rank : undefined
    const designs = typeof d.designs === 'number' ? d.designs : undefined
    if (task && rank != null && designs != null) {
      return t(`ranks #${rank} of ${designs} on ${task} cost`, `${task} 成本排名第 ${rank} / ${designs}`)
    }
    return t('higher cost than the current PoD task leader', '成本高于当前 PoD 任务领先设计')
  }

  if (f.code === 'POD_TIE_LOST') {
    const task = typeof d.task === 'string' ? d.task : undefined
    return task
      ? t(`equal cost on ${task}, started later`, `${task} 成本相同但开始较晚`)
      : t('equal PoD cost, started at a later block', 'PoD 成本相同但开始区块较晚')
  }

  if (f.code === 'POD_FAILS_VECTORS') {
    const task = typeof d.task === 'string' ? d.task : undefined
    return task
      ? t(`fails FabX test vectors for ${task}`, `未通过 ${task} 的 FabX 测试向量`)
      : t('fails FabX task test vectors', '未通过 FabX 任务测试向量')
  }

  if (f.code === 'POD_INELIGIBLE_REF') {
    return t('uses REF, not eligible for PoD mining', '包含 REF，不符合 PoD 挖矿条件')
  }

  if (f.code === 'SAME_FUNCTION') {
    const n = typeof d.circuits === 'number' ? d.circuits : undefined
    if (n != null && n > 0) {
      return t(
        `same logic as ${fmtNum(n)} ${n === 1 ? 'other circuit' : 'other circuits'}, different wiring`,
        `接线不同，但与另外 ${fmtNum(n)} 个电路逻辑相同`,
      )
    }
    return t('same logic as another circuit, different wiring', '接线不同，但与其他电路逻辑相同')
  }

  if (f.code === 'NAME_CONTAINS_KNOWN') {
    return t('name contains a known processor, different deployer', '名称包含已知处理器，部署者不同')
  }

  if (f.code === 'NAME_DEPLOYER_LOOKALIKES') {
    return t('deployer also reused a known processor name', '同一部署者还沿用过已知处理器名称')
  }

  if (f.code === 'NAME_SHARED_EARLIER') {
    return t('shares its name with an earlier processor, different deployer', '与更早的处理器同名，部署者不同')
  }

  if (f.code === 'IMPERSONATES_KNOWN') {
    return t('shares its name with a known processor', '与已知处理器同名')
  }

  return findingText(f.title, lang)
}

/** Verdict headline: carries the main reason when caution (amber) so two caution verdicts never read identically. */
export function verdictHeadline(verdict: Verdict, lang: Lang): string {
  const base = levelText(verdict.level, lang)
  if (verdict.level === 'clear') {
    const origin = verdict.findings.some((f) => f.code === 'ORIGIN')
    if (!origin) return base
    return lang === 'zh' ? `${base}：这个设计最先公开流片` : `${base}: first public tape-out of this design`
  }
  if (verdict.level !== 'caution') return base
  const reason = cautionReason(verdict, lang)
  if (!reason) return base
  return lang === 'zh' ? `${base}：${reason}` : `${base}: ${reason}`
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

export const SEVERITY: Record<Finding['severity'], readonly [string, string]> = { danger: ['Issue', '问题'], caution: ['Heads-up', '注意'], info: ['Note', '说明'] }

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
  if (s.kind === 'circuit') return `${shortAddr(s.processor)} · ${t('circuit', '电路')} #${s.id}`
  if (s.kind === 'processor') return `${t('Processor', '处理器')} ${shortAddr(s.address)}`
  return `${t('Netlist', '网表')} ${shortAddr(s.netlistId)}`
}

/** A finding's title or detail in the page's language; English when there is no translation. */
export const findingText = (text: string, lang: Lang): string => (lang === 'zh' ? (findingZh(text) ?? text) : text)

/** The mining side of a PoD circuit (cost rank, tie-loss), kept apart from the provenance level. Null when it has none. */
export function miningNote(verdict: Verdict, lang: Lang): string | null {
  const t = pick(lang)
  const f = verdict.findings.find((x) => x.code === 'POD_NOT_BEST' || x.code === 'POD_TIE_LOST' || x.code === 'POD_LEADER' || x.code === 'POD_REFERENCE_COST')
  if (!f) return null
  const d = (f.data ?? {}) as Record<string, unknown>
  const task = typeof d.task === 'string' ? d.task : null
  if (f.code === 'POD_NOT_BEST' && typeof d.rank === 'number' && typeof d.designs === 'number') {
    return t(`rank ${d.rank} of ${d.designs} on ${task ?? 'its task'} cost`, `${task ?? '该任务'} 成本排名第 ${d.rank} / ${d.designs}`)
  }
  if (f.code === 'POD_TIE_LOST') return t(`equal cost on ${task ?? 'its task'}, started later`, `${task ?? '该任务'} 成本相同但开始较晚`)
  if (f.code === 'POD_LEADER') return t(`leads ${task ?? 'its task'} among revealed designs`, `在已公开设计中领先 ${task ?? '该任务'}`)
  return t(`at ${task ?? 'its task'} reference cost`, `处于 ${task ?? '该任务'} 参考成本`)
}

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
          {verdictHeadline(verdict, lang)}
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
          {t('Engine hash (signed into badges and receipts)', '引擎哈希（写入徽章与回执签名）')} {verdict.verdictHash.slice(0, 10)}…{verdict.verdictHash.slice(-6)}
        </span>
      </footer>
    </article>
  )
}

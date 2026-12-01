// Zhen's data drawings. The five-step heat scale is the app's unit: every intensity (a processor's shared netlists,
// a design's rank) reads in the same five steps. Server-rendered SVG and CSS, no chart library.

import { heatStep } from '@/lib/explore'
import type { HeatCell } from '@/lib/explore'
import { localize, pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'

const fmt = (n: number): string => n.toLocaleString('en-US')
/** Axis labels past a million read as 10M, 1B, 1T instead of 1e7, 1e9, 1e12. */
const compact = new Intl.NumberFormat('en-US', { notation: 'compact' })

const HEAT_LABEL: readonly (readonly [string, string])[] = [
  ['No circuits', '没有电路'],
  ['No shared netlists', '没有共用网表'],
  ['Under a quarter shared', '共用不到四分之一'],
  ['Under half shared', '共用不到一半'],
  ['Under four fifths shared', '共用不到五分之四'],
  ['Four fifths or more shared', '共用五分之四以上'],
]

export const heatLabel = (step: number, lang: Lang): string => (HEAT_LABEL[step] ? pick(lang)(...HEAT_LABEL[step]) : '')

/** Five cells filled up to `step` (0 to 5), the heat meter used in tables. */
export function HeatCells({ step, lang }: { step: number; lang: Lang }) {
  return (
    <span className="hc" data-h={step} role="img" aria-label={heatLabel(step, lang)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} data-on={i <= step || undefined} />
      ))}
    </span>
  )
}

/** Every processor as one cell, largest first, coloured by the heat step of its shared netlists. */
export function HeatField({ cells, lang }: { cells: readonly HeatCell[]; lang: Lang }) {
  const t = pick(lang)
  const counts = [0, 0, 0, 0, 0, 0]
  for (const c of cells) counts[heatStep(c.circuits, c.shared)]! += 1
  return (
    <div className="hf">
      <div className="hf__grid" role="list" aria-label={t('Processors by circuits, coloured by shared netlists', '按电路数排列的处理器，颜色表示共用网表的比例')}>
        {cells.map((c) => {
          const h = heatStep(c.circuits, c.shared)
          const pct = c.circuits ? Math.round((c.shared / c.circuits) * 100) : 0
          const tip = `${c.name || t('Unnamed processor', '未命名处理器')} · ${fmt(c.circuits)} ${t('circuits', '个电路')}${c.circuits ? ` · ${pct}% ${t('share a netlist', '共用网表')}` : ''}`
          return <a key={c.address} role="listitem" className="hf__cell" data-h={h} href={localize(lang, `/processors/${c.address}`)} title={tip} aria-label={tip} />
        })}
      </div>
      <ul className="hf__legend" aria-label={t('Legend', '图例')}>
        {[5, 4, 3, 2, 1, 0].map((h) => (
          <li key={h}>
            <i className="hf__cell" data-h={h} aria-hidden="true" />
            <span>{heatLabel(h, lang)}</span>
            <b>{fmt(counts[h] ?? 0)}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A thin bar, `value` against `max`; `hot` gives it the accent. */
export function Bar({ value, max, hot = false }: { value: number; max: number; hot?: boolean }) {
  const w = max > 0 ? Math.max(2, (value / max) * 100) : 0
  return (
    <span className="bar" data-hot={hot || undefined} aria-hidden="true">
      <i style={{ width: `${w}%` }} />
    </span>
  )
}

const log = (x: number): number => Math.log10(Math.max(1, x))

/** A task's passing designs on a log cost axis, the cheapest (the leader) in the accent. */
export function CostStrip({ costs, lang }: { costs: readonly number[]; lang: Lang }) {
  const t = pick(lang)
  if (costs.length === 0) return <span className="muted">—</span>
  const lo = log(costs[0]!)
  const hi = log(costs[costs.length - 1]!)
  const x = (c: number): number => (hi === lo ? 50 : 4 + ((log(c) - lo) / (hi - lo)) * 92)
  return (
    <svg className="cs" viewBox="0 0 100 12" preserveAspectRatio="none" role="img" aria-label={t(`${costs.length} passing designs, cost ${fmt(costs[0]!)} to ${fmt(costs[costs.length - 1]!)}`, `${costs.length} 个通过的设计，成本 ${fmt(costs[0]!)} 到 ${fmt(costs[costs.length - 1]!)}`)}>
      <line x1="2" x2="98" y1="6" y2="6" />
      {costs.slice(1).map((c, i) => (
        <circle key={i} cx={x(c)} cy="6" r="2" />
      ))}
      <circle className="cs__lead" cx={x(costs[0]!)} cy="6" r="3" />
    </svg>
  )
}

export interface LadderPoint {
  readonly id: string
  readonly cost: number
  readonly circuits: number
  readonly lead: boolean
  readonly label: string
}

/**
 * Every passing design of a task on one log cost axis. Dot area is the circuits carrying the design; the leading
 * revealed design is the accent. Lower cost is to the left, where the task bonus is.
 */
export function CostLadder({ points, lang }: { points: readonly LadderPoint[]; lang: Lang }) {
  const t = pick(lang)
  if (points.length === 0) return null
  const W = 1000
  const H = 196
  const costs = points.map((p) => p.cost)
  const lo = Math.floor(log(Math.min(...costs)))
  const hi = Math.max(lo + 1, Math.ceil(log(Math.max(...costs))))
  const x = (c: number): number => 40 + ((log(c) - lo) / (hi - lo)) * (W - 80)
  const maxC = Math.max(...points.map((p) => p.circuits), 1)
  const r = (n: number): number => 5 + Math.sqrt(n / maxC) * 22
  // designs at (nearly) the same cost stack in a column around the axis, small steps, inside the plot
  const lanes: number[] = []
  const placed = [...points]
    .sort((a, b) => a.cost - b.cost)
    .map((p) => {
      const px = x(p.cost)
      let lane = 0
      while (lanes[lane] !== undefined && px - lanes[lane]! < 18) lane += 1
      lanes[lane] = px
      const off = Math.min(4, Math.ceil(lane / 2)) * 13
      return { ...p, px, py: 92 + (lane % 2 ? off : -off) }
    })
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
  const lead = placed.find((p) => p.lead)
  const most = placed.reduce((m, p) => (p.circuits > m.circuits ? p : m), placed[0]!)
  return (
    <figure className="ladder">
      <div className="ladder__scroll">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(`${points.length} passing designs by cost${lead ? `, leader at cost ${fmt(lead.cost)}` : ''}`, `${points.length} 个通过的设计，按成本排列${lead ? `，领先者成本 ${fmt(lead.cost)}` : ''}`)}>
          <defs>
            <linearGradient id="ladder-heat" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#ff5b32" stopOpacity=".16" />
              <stop offset=".35" stopColor="#ff5b32" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x="40" y="36" width={W - 80} height="124" fill="url(#ladder-heat)" />
          {ticks.map((t) => (
            <g key={t} className="ladder__tick">
              <line x1={x(10 ** t)} x2={x(10 ** t)} y1="36" y2="160" />
              <text x={x(10 ** t)} y="182" textAnchor="middle">
                {t <= 6 ? fmt(10 ** t) : compact.format(10 ** t)}
              </text>
            </g>
          ))}
          {placed.map((p) => (
            <circle key={p.id} className="ladder__dot" data-lead={p.lead || undefined} cx={p.px} cy={p.py} r={r(p.circuits)}>
              <title>{p.label}</title>
            </circle>
          ))}
          {lead ? (
            <g className="ladder__lead">
              <line x1={lead.px} x2={lead.px} y1="22" y2="34" />
              <text x={lead.px} y="16" textAnchor={lead.px > W / 2 ? 'end' : 'start'}>
                {t('Leading revealed design', '已公开设计中的领先者')} · C {fmt(lead.cost)}
              </text>
            </g>
          ) : null}
          {most && !most.lead && most.circuits > 1 ? (
            <g className="ladder__most">
              <text x={most.px} y={most.py + r(most.circuits) + 16} textAnchor="middle">
                {t(`${fmt(most.circuits)} circuits carry this design`, `${fmt(most.circuits)} 个电路用这个设计`)} · C {fmt(most.cost)}
              </text>
            </g>
          ) : null}
        </svg>
      </div>
      <figcaption>
        <span>{t('Lower cost earns the bonus', '成本越低越能拿到奖励')}</span>
        <span>{t('Dot size: circuits carrying the design', '圆点大小：用这个设计的电路数')}</span>
      </figcaption>
    </figure>
  )
}

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { KNOWN_PROCESSORS } from '@zhen/indexer'
import { CostLadder } from '@/components/Viz'
import { WatchButton } from '@/components/WatchButton'
import { GetAlertsButton } from '@/components/GetAlertsButton'
import { i18n } from '@/lib/i18n'
import { podBoard, podTaskEnSummary } from '@/lib/pod'
import type { DesignStatus } from '@/lib/pod'
import { pathFor } from '@/lib/public-verdict'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'

export const dynamic = 'force-dynamic'

const POD = Object.keys(KNOWN_PROCESSORS)[0]!
type Params = Promise<{ task: string }>

const load = cache((raw: string) => (/^\d{1,4}$/.test(raw) ? podBoard(Number(raw)) : undefined))

const STATUS: Record<DesignStatus, readonly [string, string]> = {
  leading: ['Leading revealed design', '已公开设计中的领先者'],
  'tie-later': ['Same cost, started later', '成本相同，开始较晚'],
  ranked: ['Higher cost', '成本较高'],
  ref: ['Uses REF, not eligible', '使用 REF，不符合条件'],
  fails: ['Fails FabX vectors', '没有通过 FabX 测试向量'],
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang, t } = await i18n()
  const b = load((await params).task)
  if (!b) return {}
  return pageMeta(
    t(`${b.task.code} designs ranked by cost`, `${b.task.code} 设计按成本排名`),
    t(
      `${b.task.passing} designs pass FabX’s test vectors for ${b.task.code}. The lowest cost earns the task bonus.`,
      `${b.task.passing} 个设计通过了 FabX 对 ${b.task.code} 的测试向量。成本最低的拿到任务奖励。`,
    ),
    `/pod/${b.task.id}`,
    lang,
  )
}

export default async function PodTaskPage({ params }: { params: Params }) {
  const { lang, t, l } = await i18n()
  const b = load((await params).task)
  if (!b) notFound()
  const { task, rows } = b
  const short = (h: string): string => `${h.slice(0, 10)}…${h.slice(-6)}`

  return (
    <>
      <nav className="vp__crumbs" aria-label={t('Breadcrumb', '位置')}>
        <ol>
          <li>
            <a href={l('/pod')}>{t('PoD tasks', 'PoD 任务')}</a>
          </li>
          <li>
            <span aria-current="page">{task.code}</span>
          </li>
        </ol>
      </nav>
      <header className="pg-head pg-head--row">
        <div>
          <h1>
            {task.code}{' '}
            <span className="pg-head__sub">{lang === 'zh' ? task.title : podTaskEnSummary(task)}</span>
          </h1>
          <p>
            {t(
              `${task.nIn} inputs, ${task.nOut} outputs, ${task.cycles} ${task.cycles === 1 ? 'cycle' : 'cycles'}. Designs are ranked by cost among those that pass FabX’s test vectors; the lowest cost, started first, earns the task bonus.`,
              `${task.nIn} 个输入，${task.nOut} 个输出，${task.cycles} 个周期。在通过 FabX 测试向量的设计中按成本排名；成本最低、最早开始的拿到任务奖励。`,
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
          <WatchButton lang={lang} target={`task:${task.id}`} label={task.code} baselineBestCost={task.bestCost} />
          <GetAlertsButton lang={lang} targets={[`task:${task.id}`]} />
        </div>
      </header>

      <section className="kpis kpis--4" aria-label={t('Task in numbers', '任务数据')}>
        <div className="kpi">
          <p className="kpi__label">{t('Designs revealed', '已公开设计')}</p>
          <p className="kpi__value">{fmt(task.designs)}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Pass FabX vectors', '通过 FabX 测试向量')}</p>
          <p className="kpi__value">{fmt(task.passing)}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Lowest cost', '最低成本')}</p>
          <p className="kpi__value">{task.bestCost != null ? fmt(task.bestCost) : '—'}</p>
        </div>
        <div className="kpi">
          <p className="kpi__label">{t('Circuits mined', '挖矿电路')}</p>
          <p className="kpi__value">{fmt(task.circuits)}</p>
        </div>
      </section>

      <section className="panel-app" aria-labelledby="ladder-h">
        <header className="panel-app__head">
          <h2 id="ladder-h">{t('Cost ladder', '成本阶梯')}</h2>
          <p>{t('Every design that passes FabX’s vectors, on a log cost axis.', '每个通过 FabX 测试向量的设计，放在对数成本轴上。')}</p>
        </header>
        <CostLadder
          points={rows
            .filter((r) => r.rank !== null && r.cost !== null)
            .map((r) => ({ id: r.netlistId, cost: r.cost!, circuits: r.circuits, lead: r.status === 'leading', label: t(`Rank ${r.rank} · C ${fmt(r.cost!)} · ${fmt(r.circuits)} circuits`, `第 ${r.rank} 名 · C ${fmt(r.cost!)} · ${fmt(r.circuits)} 个电路`) }))}
          lang={lang}
        />
      </section>

      <section className="panel-app panel-app--flush" aria-label={t('Designs', '设计')}>
        <table className="tbl tbl--dir">
          <thead>
            <tr>
              <th scope="col" className="num">
                {t('Rank', '排名')}
              </th>
              <th scope="col">{t('Design (netlist)', '设计（网表）')}</th>
              <th scope="col" className="num">
                {t('Cost C', '成本 C')}
              </th>
              <th scope="col">{t('Status', '状态')}</th>
              <th scope="col">{t('First circuit', '第一个电路')}</th>
              <th scope="col" className="num">
                {t('Started at block', '开始区块')}
              </th>
              <th scope="col" className="num">
                {t('Circuits with it', '用它的电路')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.netlistId} data-status={r.status}>
                <td className="num" data-label={t('Rank', '排名')}>{r.rank ?? '—'}</td>
                <td className="td-head">
                  <a className="mono" href={l(pathFor({ kind: 'netlist', netlistId: r.netlistId }))}>
                    {short(r.netlistId)}
                  </a>
                </td>
                <td className="num" data-label={t('Cost C', '成本 C')}>{r.cost != null ? fmt(r.cost) : '—'}</td>
                <td className="td-lead" data-label={t('Status', '状态')}>
                  <span className="status" data-status={r.status}>
                    {t(...STATUS[r.status])}
                    {r.status === 'fails' && r.failedVector != null ? t(` (vector ${r.failedVector})`, `（向量 ${r.failedVector}）`) : ''}
                  </span>
                </td>
                <td data-label={t('First circuit', '第一个电路')}>
                  <a href={l(pathFor({ kind: 'circuit', processor: POD, id: r.firstId }))}>#{r.firstId}</a>
                </td>
                <td className="num" data-label={t('Started at block', '开始区块')}>{fmt(r.firstStart)}</td>
                <td className="num" data-label={t('Circuits with it', '用它的电路')}>{fmt(r.circuits)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="note-app">{t('Designs still sealed in a FabX commitment are not visible until revealed, so this ranking can change after a reveal.', '仍封存在 FabX 承诺中的设计在公开前看不到，所以公开后排名可能变化。')}</p>
    </>
  )
}

import type { Metadata } from 'next'
import { Bar, HeatCells, HeatField } from '@/components/Viz'
import { heatField, heatStep, nameGroups, processorList, topNetlists } from '@/lib/explore'
import { i18n } from '@/lib/i18n'
import type { Lang, T } from '@/lib/lang'
import { pathFor } from '@/lib/public-verdict'
import { pageMeta } from '@/lib/share'
import { fmt, indexStats } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Overview of TapeOut on X Layer', 'X Layer 上 TapeOut 概览'),
    t(
      'Every TapeOut processor on X Layer as a heat field of shared netlists, the netlists repeated most often and the names several processors use.',
      'X Layer 上每个 TapeOut 处理器的共用网表热力图、重复最多的网表，以及多个处理器共用的名称。',
    ),
    '/app',
    lang,
  )
}

const short = (h: string, a = 6, b = 4): string => `${h.slice(0, a)}…${h.slice(-b)}`

export default async function OverviewPage() {
  const { lang, t, l } = await i18n()
  const s = indexStats()
  const cells = heatField()
  const shared = cells.reduce((n, c) => n + c.shared, 0)
  const pct = Math.round((shared / Math.max(1, s.circuits)) * 100)
  const netlists = topNetlists(8)
  const names = nameGroups(7)
  const largest = processorList('', 'circuits', 1, 7).rows
  const newest = processorList('', 'newest', 1, 7).rows

  return (
    <>
      <header className="pg-head">
        <h1>{t('Overview', '概览')}</h1>
        <p>
          {t('All of TapeOut on X Layer, from the snapshot at block', 'X Layer 上的全部 TapeOut 数据，快照区块')} <span className="mono">{fmt(s.block)}</span>
          {t('. Every cell, row and name opens its own page and verdict.', '。每个格子、每一行、每个名称都能打开自己的页面和检查结果。')}
        </p>
      </header>

      <section className="panel-app heatmap" aria-labelledby="heat-h">
        <div className="heat__copy">
          <h2 id="heat-h" className="eyebrow">
            {t('Distinct designs vs. shared netlists', '不同设计与共用网表')}
          </h2>
          <p className="heat__figure">
            {pct}
            <span>%</span>
          </p>
          <p className="heat__lede">
            {t(
              `of ${fmt(s.circuits)} circuits share a netlist; ${fmt(s.provenance.referenceDesign)} are PoD reference-cost reuses (${fmt(s.referenceNetlists)} baselines) and ${fmt(s.provenance.commonTemplate)} are common templates (${fmt(s.templateNetlists)} starters).`,
              `的电路（共 ${fmt(s.circuits)} 个）共用网表；其中 ${fmt(s.provenance.referenceDesign)} 次为 PoD 参考基线复用，${fmt(s.provenance.commonTemplate)} 次为常见起始模板复用。`,
            )}
          </p>
          <dl className="heat__facts">
            <div>
              <dt>{t('Processors', '处理器')}</dt>
              <dd>{fmt(s.processors)}</dd>
            </div>
            <div>
              <dt>{t('Distinct designs (origins)', '不同设计（起点）')}</dt>
              <dd>{fmt(s.uniqueNetlists)}</dd>
            </div>
            <div>
              <dt>{t('Same name, different deployer', '同名但部署者不同')}</dt>
              <dd>{fmt(s.podLookalikes)}</dd>
            </div>
          </dl>
        </div>
        <div className="heat__field">
          <p className="heat__hint">{t('One cell per processor, largest first. Tap or hover to inspect and open.', '每个处理器一个格子，大的在前。轻点或悬停可查看并打开。')}</p>
          <HeatField cells={cells} lang={lang} />
        </div>
      </section>

      <div className="panels panels--7-5">
        <section className="panel-app" aria-labelledby="nl-h">
          <header className="panel-app__head">
            <h2 id="nl-h">{t('Most repeated netlists', '重复最多的网表')}</h2>
            <p>{t('The same circuit bytes, taped out again and again.', '同样的电路字节，一次又一次地流片。')}</p>
          </header>
          <ol className="rank">
            {netlists.map((n, i) => (
              <li key={n.netlistId}>
                <span className="rank__n">{i + 1}</span>
                <a className="mono" href={l(pathFor({ kind: 'netlist', netlistId: n.netlistId }))}>
                  {short(n.netlistId, 10, 6)}
                </a>
                <Bar value={n.circuits} max={netlists[0]?.circuits ?? 1} hot={i === 0} />
                <span className="rank__v">{fmt(n.circuits)}</span>
                <span className="rank__meta">
                  {t(
                    `${fmt(n.processors)} ${n.processors === 1 ? 'processor' : 'processors'} · ${fmt(n.holders)} ${n.holders === 1 ? 'holder' : 'holders'}`,
                    `${fmt(n.processors)} 个处理器 · ${fmt(n.holders)} 个持有者`,
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="panel-app" aria-labelledby="nm-h">
          <header className="panel-app__head">
            <h2 id="nm-h">{t('Names several processors use', '多个处理器共用的名称')}</h2>
            <p>{t('Check the deployer before trusting a name.', '相信一个名称之前，先核对部署者。')}</p>
          </header>
          <ul className="names">
            {names.map((n) => (
              <li key={n.name}>
                <a href={l(`/processors?q=${encodeURIComponent(n.name)}`)}>{n.name}</a>
                <span
                  className="names__dots"
                  role="img"
                  aria-label={t(
                    `${n.processors} ${n.processors === 1 ? 'processor' : 'processors'} from ${n.deployers} ${n.deployers === 1 ? 'deployer' : 'deployers'}`,
                    `${n.processors} 个处理器，来自 ${n.deployers} 个部署者`,
                  )}
                >
                  {Array.from({ length: n.processors }, (_, i) => (
                    <i key={i} />
                  ))}
                </span>
                <span className="names__v">
                  {t(`${n.processors} from ${n.deployers} ${n.deployers === 1 ? 'deployer' : 'deployers'}`, `${n.processors} 个，来自 ${n.deployers} 个部署者`)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="panels">
        <ProcessorPanel id="big-h" title={t('Largest processors', '最大的处理器')} note={t('By circuits taped out.', '按流片的电路数。')} rows={largest} more={l('/processors?sort=circuits')} lang={lang} t={t} l={l} />
        <ProcessorPanel id="new-h" title={t('Newest processors', '最新的处理器')} note={t('Most recently deployed.', '最近部署的。')} rows={newest} more={l('/processors?sort=newest')} lang={lang} t={t} l={l} />
      </div>
    </>
  )
}

interface PanelProps {
  id: string
  title: string
  note: string
  rows: ReturnType<typeof processorList>['rows']
  more: string
  lang: Lang
  t: T
  l: (href: string) => string
}

function ProcessorPanel({ id, title, note, rows, more, lang, t, l }: PanelProps) {
  const max = Math.max(...rows.map((r) => r.circuits), 1)
  return (
    <section className="panel-app" aria-labelledby={id}>
      <header className="panel-app__head panel-app__head--row">
        <div>
          <h2 id={id}>{title}</h2>
          <p>{note}</p>
        </div>
        <a className="panel-app__more" href={more}>
          {t('All processors', '全部处理器')}
        </a>
      </header>
      <ul className="plist">
        {rows.map((r) => (
          <li key={r.address}>
            <a href={l(pathFor({ kind: 'processor', address: r.address }))}>
              <span className="plist__name">{r.name || t('Unnamed processor', '未命名处理器')}</span>
              <span className="plist__addr mono">{short(r.address)}</span>
            </a>
            <HeatCells step={heatStep(r.circuits, r.shared)} lang={lang} />
            <Bar value={r.circuits} max={max} />
            <span className="plist__v">{fmt(r.circuits)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

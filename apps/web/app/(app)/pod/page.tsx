import type { Metadata } from 'next'
import { CostStrip } from '@/components/Viz'
import { i18n } from '@/lib/i18n'
import { podCostSpreads, podTaskEnTitle, podTasks } from '@/lib/pod'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('FabX PoD tasks', 'FabX PoD 任务'),
    t(
      'Every FabX proof-of-design task with mined designs: how many pass FabX’s test vectors and the lowest cost so far.',
      '每个有挖矿设计的 FabX PoD 任务：多少设计通过了 FabX 的测试向量，以及目前的最低成本。',
    ),
    '/pod',
    lang,
  )
}

export default async function PodTasksPage() {
  const { lang, t, l } = await i18n()
  const tasks = podTasks().filter((t) => t.designs > 0)
  const spreads = podCostSpreads()
  return (
    <>
      <header className="pg-head">
        <h1>{t('PoD tasks', 'PoD 任务')}</h1>
        <p>
          {t(
            'FabX pays a task bonus only to the lowest-cost design that passes its test vectors. Before you buy a mining circuit, open its task to see where its design ranks.',
            'FabX 只给通过测试向量、成本最低的设计发任务奖励。买挖矿电路之前，打开它的任务看看设计排第几。',
          )}
        </p>
      </header>

      <section className="panel-app panel-app--flush" aria-label={t('Tasks', '任务')}>
        <table className="tbl tbl--dir">
          <thead>
            <tr>
              <th scope="col">{t('Task', '任务')}</th>
              <th scope="col" className="num">
                {t('In / out', '输入 / 输出')}
              </th>
              <th scope="col" className="num">
                {t('Designs', '设计')}
              </th>
              <th scope="col" className="num">
                {t('Passing', '通过')}
              </th>
              <th scope="col" className="num">
                {t('Lowest cost', '最低成本')}
              </th>
              <th scope="col">{t('Cost spread (log)', '成本分布（对数）')}</th>
              <th scope="col" className="num">
                {t('Circuits mined', '挖矿电路')}
              </th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task.id}>
                <td className="td-head">
                  <a href={l(`/pod/${task.id}`)}>{task.code}</a>
                  <span className="tbl__sub">
                    {lang === 'zh'
                      ? `${task.kind === 'comb' ? '组合逻辑' : task.kind === 'seq' ? '时序逻辑' : task.kind}${task.title ? ` · ${task.title}` : ''}`
                      : `${task.kind === 'comb' ? 'Combinational' : task.kind === 'seq' ? 'Sequential' : task.kind} · ${podTaskEnTitle(task)}`}
                  </span>
                </td>
                <td className="num" data-label={t('In / out', '输入 / 输出')}>
                  {task.nIn} / {task.nOut}
                </td>
                <td className="num" data-label={t('Designs', '设计')}>{fmt(task.designs)}</td>
                <td className="num" data-label={t('Passing', '通过')}>{fmt(task.passing)}</td>
                <td className="num" data-label={t('Lowest cost', '最低成本')}>{task.bestCost != null ? fmt(task.bestCost) : '—'}</td>
                <td className="cs-cell td-wide" data-label={t('Cost spread (log)', '成本分布（对数）')}>
                  <CostStrip costs={spreads.get(task.id) ?? []} lang={lang} />
                </td>
                <td className="num" data-label={t('Circuits mined', '挖矿电路')}>{fmt(task.circuits)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="note-app">{t('Designs still sealed in a FabX commitment are not visible until revealed, so a ranking can change after a reveal.', '仍封存在 FabX 承诺中的设计在公开前看不到，所以公开后排名可能变化。')}</p>
    </>
  )
}

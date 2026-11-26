import type { Metadata } from 'next'
import { Pager } from '@/components/VerdictPage'
import { Bar, HeatCells } from '@/components/Viz'
import { heatStep, PROCESSOR_SORTS, processorList } from '@/lib/explore'
import type { ProcessorSort } from '@/lib/explore'
import { i18n } from '@/lib/i18n'
import { pathFor } from '@/lib/public-verdict'
import { pageParam } from '@/lib/records'
import { pageMeta } from '@/lib/share'
import { fmt } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('TapeOut processors on X Layer', 'X Layer 上的 TapeOut 处理器'),
    t(
      'Every processor deployed through the TapeOut factory: its circuits, its deployer and the other processors that use its name.',
      '通过 TapeOut 工厂部署的每个处理器：它的电路、部署者，以及使用同一名称的其他处理器。',
    ),
    '/processors',
    lang,
  )
}

const SIZE = 50
const SORT_LABEL: Record<ProcessorSort, readonly [string, string]> = {
  circuits: ['Most circuits', '电路最多'],
  newest: ['Newest', '最新'],
  oldest: ['Oldest', '最早'],
  name: ['Name', '名称'],
}
const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

type Search = Promise<Record<string, string | string[] | undefined>>
const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] : v) ?? ''

export default async function ProcessorsPage({ searchParams }: { searchParams: Search }) {
  const { lang, t, l } = await i18n()
  const sp = await searchParams
  const q = one(sp.q).slice(0, 80)
  const sortRaw = one(sp.sort)
  const sort: ProcessorSort = (PROCESSOR_SORTS as readonly string[]).includes(sortRaw) ? (sortRaw as ProcessorSort) : 'circuits'
  const page = pageParam(sp.page)
  const { rows, total } = processorList(q, sort, page, SIZE)
  const maxCircuits = Math.max(1, ...rows.map((r) => r.circuits))
  const base = `/processors?${new URLSearchParams({ ...(q ? { q } : {}), sort }).toString()}`

  return (
    <>
      <header className="pg-head">
        <h1>{t('Processors', '处理器')}</h1>
        <p>
          {t(
            'Every processor deployed through the TapeOut factory. A name shared with other processors is worth checking against its deployer.',
            '通过 TapeOut 工厂部署的每个处理器。如果名称和其他处理器相同，值得核对一下部署者。',
          )}
        </p>
      </header>

      <form className="toolbar" action={l('/processors')} method="get" role="search">
        <label htmlFor="p-q" className="sr-only">
          {t('Filter by name or address', '按名称或地址筛选')}
        </label>
        <input id="p-q" name="q" defaultValue={q} placeholder={t('Filter by name or 0x address', '按名称或 0x 地址筛选')} autoComplete="off" spellCheck={false} />
        <label htmlFor="p-sort" className="sr-only">
          {t('Sort', '排序')}
        </label>
        <select id="p-sort" name="sort" defaultValue={sort}>
          {PROCESSOR_SORTS.map((k) => (
            <option key={k} value={k}>
              {t(...SORT_LABEL[k])}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn--secondary">
          {t('Apply', '应用')}
        </button>
        <span className="toolbar__count" aria-live="polite">
          {t(`${fmt(total)} ${total === 1 ? 'processor' : 'processors'}`, `${fmt(total)} 个处理器`)}
        </span>
      </form>

      <section className="panel-app panel-app--flush" aria-label={t('Processors', '处理器')}>
        {rows.length === 0 ? (
          <p className="empty">{t(`No processor matches “${q}”.`, `没有处理器匹配“${q}”。`)}</p>
        ) : (
          <table className="tbl tbl--dir">
            <thead>
              <tr>
                <th scope="col">{t('Name', '名称')}</th>
                <th scope="col">{t('Address', '地址')}</th>
                <th scope="col" className="num">
                  {t('Circuits', '电路')}
                </th>
                <th scope="col">{t('Shared netlists', '共用网表')}</th>
                <th scope="col">{t('Deployer', '部署者')}</th>
                <th scope="col" className="num">
                  {t('Created at block', '创建区块')}
                </th>
                <th scope="col">{t('Name shared', '名称重复')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.address}>
                  <td className="td-head">
                    <a href={l(pathFor({ kind: 'processor', address: r.address }))}>{r.name || t('Unnamed processor', '未命名处理器')}</a>
                    <span className="tbl__sub">{t('Index', '编号')} {r.idx}</span>
                  </td>
                  <td className="mono" data-label={t('Address', '地址')}>{short(r.address)}</td>
                  <td className="num" data-label={t('Circuits', '电路')}>
                    <span className="num-bar">
                      {fmt(r.circuits)}
                      <Bar value={Math.log10(r.circuits + 1)} max={Math.log10(maxCircuits + 1)} />
                    </span>
                  </td>
                  <td data-label={t('Shared netlists', '共用网表')}>
                    <span className="heat-cell">
                      <HeatCells step={heatStep(r.circuits, r.shared)} lang={lang} />
                      <span className="muted">{r.circuits ? `${Math.round((r.shared / r.circuits) * 100)}%` : '—'}</span>
                    </span>
                  </td>
                  <td className="mono" data-label={t('Deployer', '部署者')}>{r.creator ? short(r.creator) : '—'}</td>
                  <td className="num" data-label={t('Created at block', '创建区块')}>{r.createdBlock != null ? fmt(r.createdBlock) : '—'}</td>
                  <td data-label={t('Name shared', '名称重复')}>{r.namesakes > 0 ? <span className="tag">{t(`With ${r.namesakes} more`, `另有 ${r.namesakes} 个`)}</span> : <span className="muted">{t('No', '否')}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <Pager base={base} page={page} total={total} size={SIZE} lang={lang} />
    </>
  )
}

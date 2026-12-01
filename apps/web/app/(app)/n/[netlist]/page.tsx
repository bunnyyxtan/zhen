import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { Pager, RecordList, VerdictPage } from '@/components/VerdictPage'
import { findingText, verdictHeadline } from '@/components/VerdictView'
import { i18n } from '@/lib/i18n'
import { pathFor, verdictOrReason } from '@/lib/public-verdict'
import { netlistCircuits, netlistInfo, netlistMetrics, PAGE_SIZE, pageParam, twinCircuits } from '@/lib/records'
import { pageMeta } from '@/lib/share'
import { parseSubject } from '@/lib/subject'

export const dynamic = 'force-dynamic'

type Params = Promise<{ netlist: string }>
type Search = Promise<Record<string, string | string[] | undefined>>

const short = (h: string): string => `${h.slice(0, 10)}…${h.slice(-6)}`

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

const load = cache((netlist: string, fpHash?: string, cost?: string) => {
  const q = new URLSearchParams({ netlistId: netlist })
  if (fpHash && /^0x[0-9a-fA-F]{64}$/.test(fpHash)) q.set('fpHash', fpHash)
  if (cost && /^\d{1,15}$/.test(cost)) q.set('cost', cost)
  const subject = parseSubject(q)
  if (typeof subject === 'string' || subject.kind !== 'netlist') return undefined
  return { subject, n: netlistInfo(subject.netlistId), m: netlistMetrics(subject.netlistId), verdict: verdictOrReason(subject) }
})

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { netlist } = await params
  const { lang, t } = await i18n()
  const d = load(netlist)
  if (!d) return {}
  const title = `${t('Netlist', '网表')} ${short(d.subject.netlistId)}`
  if (typeof d.verdict === 'string') return { title: `Zhen | ${title}`, robots: { index: false } }
  return pageMeta(`${title}${t(': ', '：')}${verdictHeadline(d.verdict, lang)}`, d.verdict.findings.map((f) => findingText(f.title, lang)).join(t('. ', '。')).slice(0, 200), pathFor(d.subject), lang)
}

export default async function NetlistPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { netlist } = await params
  const sp = await searchParams
  const { lang, t, l } = await i18n()
  const fpHash = one(sp.fpHash)
  const cost = one(sp.cost)
  const d = load(netlist, fpHash, cost)
  if (!d) notFound()
  const base = pathFor(d.subject)
  if (`/n/${netlist}` !== base) {
    const qs = new URLSearchParams({ ...(fpHash ? { fpHash } : {}), ...(cost ? { cost } : {}) }).toString()
    permanentRedirect(l(`${base}${qs ? `?${qs}` : ''}`))
  }
  const { subject, n, m } = d
  const page = pageParam(sp.page)
  const rows = n ? netlistCircuits(subject.netlistId, page) : []
  const twins = twinCircuits(subject.netlistId, subject.fpHash)
  const apiParams = new URLSearchParams({
    netlistId: subject.netlistId,
    ...(subject.fpHash ? { fpHash: subject.fpHash } : {}),
    ...(subject.cost != null ? { cost: String(subject.cost) } : {}),
  })

  return (
    <VerdictPage
      crumbs={[{ label: t('Check', '检查'), href: '/check' }, { label: t('Netlist', '网表') }]}
      title={`${t('Netlist', '网表')} ${short(subject.netlistId)}`}
      sub={t('The exact circuit bytes, wherever they were taped out on X Layer', '电路的确切字节，以及它在 X Layer 上的所有流片位置')}
      verdict={d.verdict}
      apiHref={`/api/v1/check?${apiParams.toString()}`}
      lang={lang}
      facts={[
        { label: t('Inputs and outputs', '输入和输出'), value: n ? t(`${n.nIn} in, ${n.nOut} out`, `${n.nIn} 个输入，${n.nOut} 个输出`) : t('Unknown', '未知') },
        { label: t('Circuits with it', '带有它的电路'), value: n ? n.circuits.toLocaleString('en-US') : t('None indexed', '未索引') },
        ...(m
          ? [
              {
                label: t('Gates', '门结构'),
                value: `${m.nand.toLocaleString('en-US')} NAND · ${m.latch.toLocaleString('en-US')} LATCH${m.refs > 0 ? ` · ${m.refs} REF` : ''}`,
              },
              ...(m.cost != null && m.depth != null
                ? [{ label: t('PoD cost', 'PoD 成本'), value: `C = ${m.cost.toLocaleString('en-US')} · ${t('depth', '深度')} ${m.depth}` }]
                : []),
            ]
          : subject.cost != null
            ? [{ label: t('Claimed PoD cost', '本地 PoD 成本'), value: `C = ${subject.cost.toLocaleString('en-US')}` }]
            : []),
        {
          label: t('Behaviour check', '行为比对'),
          value: n?.fpKind === 'exhaustive' ? t('Full truth table', '完整真值表') : n?.fpKind === 'sampled' ? t('Sampled inputs', '抽样输入') : subject.fpHash ? t('Client fingerprint', '本地行为指纹') : t('Not compared', '未比对'),
        },
      ]}
    >
      {n && n.circuits > 0 ? (
        <RecordList
          id="holders-h"
          wide
          title={t('Circuits with this netlist', '带有这个网表的电路')}
          note={t('Every circuit in the index that carries these exact bytes. Open one for its own verdict.', '索引中带有这些确切字节的每个电路。打开一个查看它的检查结果。')}
          lang={lang}
          rows={rows.map((r) => ({
            key: `${r.processor}-${r.id}`,
            href: pathFor({ kind: 'circuit', processor: r.processor, id: r.id }),
            label: `${r.processorName || t('Unnamed processor', '未命名处理器')} #${r.id}`,
            sub: `${r.id}.2.${r.idx} · ${r.processor.slice(0, 6)}…${r.processor.slice(-4)}`,
          }))}
          pager={<Pager base={base} page={page} total={n.circuits} size={PAGE_SIZE} lang={lang} />}
        />
      ) : null}
      {twins.length > 0 ? (
        <RecordList
          id="twins-h"
          wide
          title={t('Circuits with the same behaviour', '行为相同的电路')}
          note={t('Different netlist bytes, matched by Zhen’s behaviour fingerprint. Open one to compare.', '网表字节不同，但行为指纹一致。打开一个对比查看。')}
          lang={lang}
          rows={twins.map((r) => ({
            key: `${r.processor}-${r.id}`,
            href: pathFor({ kind: 'circuit', processor: r.processor, id: r.id }),
            label: `${r.processorName || t('Unnamed processor', '未命名处理器')} #${r.id}`,
            sub: `${r.id}.2.${r.idx} · ${r.processor.slice(0, 6)}…${r.processor.slice(-4)}`,
          }))}
        />
      ) : null}
    </VerdictPage>
  )
}

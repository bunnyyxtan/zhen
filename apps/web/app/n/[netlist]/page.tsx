import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { Pager, RecordList, VerdictPage } from '@/components/VerdictPage'
import { LEVEL_TEXT } from '@/components/VerdictView'
import { pathFor, verdictOrReason } from '@/lib/public-verdict'
import { netlistCircuits, netlistInfo, PAGE_SIZE, pageParam } from '@/lib/records'
import { parseSubject } from '@/lib/subject'

export const dynamic = 'force-dynamic'

type Params = Promise<{ netlist: string }>
type Search = Promise<Record<string, string | string[] | undefined>>

const short = (h: string): string => `${h.slice(0, 10)}…${h.slice(-6)}`

const load = cache((netlist: string) => {
  const subject = parseSubject(new URLSearchParams({ netlistId: netlist }))
  if (typeof subject === 'string' || subject.kind !== 'netlist') return undefined
  return { subject, n: netlistInfo(subject.netlistId), verdict: verdictOrReason(subject) }
})

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { netlist } = await params
  const d = load(netlist)
  if (!d) return {}
  const title = `Netlist ${short(d.subject.netlistId)}`
  if (typeof d.verdict === 'string') return { title: `${title} · Zhen`, robots: { index: false } }
  return {
    title: `${title}: ${LEVEL_TEXT[d.verdict.level]} · Zhen`,
    description: d.verdict.findings.map((f) => f.title).join('. ').slice(0, 200),
    alternates: { canonical: pathFor(d.subject) },
  }
}

export default async function NetlistPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { netlist } = await params
  const d = load(netlist)
  if (!d) notFound()
  const base = pathFor(d.subject)
  if (`/n/${netlist}` !== base) permanentRedirect(base)
  const { subject, n } = d
  const page = pageParam((await searchParams).page)
  const rows = n ? netlistCircuits(subject.netlistId, page) : []

  return (
    <VerdictPage
      crumbs={[{ label: 'Check', href: '/check' }, { label: 'Netlist' }]}
      title={`Netlist ${short(subject.netlistId)}`}
      sub="The exact circuit bytes, wherever they were taped out on X Layer"
      verdict={d.verdict}
      apiHref={`/api/v1/check?netlistId=${subject.netlistId}`}
      facts={[
        { label: 'Inputs and outputs', value: n ? `${n.nIn} in, ${n.nOut} out` : 'Unknown' },
        { label: 'Circuits with it', value: n ? n.circuits.toLocaleString('en-US') : 'None indexed' },
        {
          label: 'Behaviour check',
          value: n?.fpKind === 'exhaustive' ? 'Full truth table' : n?.fpKind === 'sampled' ? 'Sampled inputs' : 'Not compared',
        },
      ]}
    >
      {n && n.circuits > 0 ? (
        <RecordList
          id="holders-h"
          title="Circuits with this netlist"
          note="Every circuit in the index that carries these exact bytes. Open one for its own verdict."
          rows={rows.map((r) => ({
            key: `${r.processor}-${r.id}`,
            href: pathFor({ kind: 'circuit', processor: r.processor, id: r.id }),
            label: `${r.processorName || 'Unnamed processor'} #${r.id}`,
            sub: `${r.id}.2.${r.idx}`,
          }))}
          pager={<Pager base={base} page={page} total={n.circuits} size={PAGE_SIZE} />}
        />
      ) : null}
    </VerdictPage>
  )
}

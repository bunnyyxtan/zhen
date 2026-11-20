import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { Addr, Pager, RecordList, VerdictPage } from '@/components/VerdictPage'
import { LEVEL_TEXT } from '@/components/VerdictView'
import { pathFor, verdictOrReason } from '@/lib/public-verdict'
import { PAGE_SIZE, pageParam, processorCircuits, processorInfo } from '@/lib/records'
import { parseSubject } from '@/lib/subject'

export const dynamic = 'force-dynamic'

type Params = Promise<{ processor: string }>
type Search = Promise<Record<string, string | string[] | undefined>>

const load = cache((processor: string) => {
  const subject = parseSubject(new URLSearchParams({ processor }))
  if (typeof subject === 'string' || subject.kind !== 'processor') return undefined
  return { subject, p: processorInfo(subject.address), verdict: verdictOrReason(subject) }
})

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { processor } = await params
  const d = load(processor)
  if (!d) return {}
  const title = d.p?.name || 'Processor'
  if (typeof d.verdict === 'string') return { title: `${title} · Zhen`, robots: { index: false } }
  const description = d.verdict.findings.map((f) => f.title).join('. ').slice(0, 200)
  return {
    title: `${title} processor: ${LEVEL_TEXT[d.verdict.level]} · Zhen`,
    description,
    alternates: { canonical: pathFor(d.subject) },
    openGraph: { title: `${title} processor: ${LEVEL_TEXT[d.verdict.level]}`, description },
  }
}

export default async function ProcessorPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { processor } = await params
  const d = load(processor)
  if (!d) notFound()
  const base = pathFor(d.subject)
  if (`/p/${processor}` !== base) permanentRedirect(base)
  const { subject, p } = d
  const page = pageParam((await searchParams).page)
  const rows = p ? processorCircuits(subject.address, page) : []

  return (
    <VerdictPage
      crumbs={[{ label: 'Check', href: '/check' }, { label: p?.name || 'Processor' }]}
      title={p?.name || 'Unnamed processor'}
      sub={p ? `Processor ${p.idx} in the TapeOut factory on X Layer` : 'Processor on X Layer'}
      verdict={d.verdict}
      apiHref={`/api/v1/check?processor=${subject.address}`}
      facts={[
        { label: 'Address', value: <Addr value={subject.address} /> },
        { label: 'Deployer', value: p?.creator ? <Addr value={p.creator} /> : 'Not indexed yet' },
        { label: 'Created at block', value: p?.createdBlock != null ? p.createdBlock.toLocaleString('en-US') : 'Not indexed yet' },
        { label: 'Circuits', value: p ? p.circuits.toLocaleString('en-US') : 'None indexed' },
      ]}
    >
      {p && p.circuits > 0 ? (
        <RecordList
          id="circuits-h"
          title="Circuits on this processor"
          note="Open a circuit for its own verdict. The count beside each one is how many other circuits in the index carry the same netlist."
          rows={rows.map((r) => ({
            key: String(r.id),
            href: pathFor({ kind: 'circuit', processor: r.processor, id: r.id }),
            label: `#${r.id}`,
            sub: `${r.id}.2.${r.idx}`,
            ...(r.shared > 0 ? { tag: `Netlist shared by ${r.shared.toLocaleString('en-US')} more` } : {}),
          }))}
          pager={<Pager base={base} page={page} total={p.circuits} size={PAGE_SIZE} />}
        />
      ) : null}
    </VerdictPage>
  )
}

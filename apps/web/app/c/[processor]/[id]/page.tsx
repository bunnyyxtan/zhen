import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { Addr, VerdictPage } from '@/components/VerdictPage'
import { LEVEL_TEXT } from '@/components/VerdictView'
import { pathFor, verdictOrReason } from '@/lib/public-verdict'
import { circuitInfo, holdersAsOf, processorInfo } from '@/lib/records'
import { pageMeta } from '@/lib/share'
import { parseSubject } from '@/lib/subject'

export const dynamic = 'force-dynamic'

type Params = Promise<{ processor: string; id: string }>

const load = cache((processor: string, id: string) => {
  const subject = parseSubject(new URLSearchParams({ processor, id }))
  if (typeof subject === 'string' || subject.kind !== 'circuit') return undefined
  const p = processorInfo(subject.processor)
  return { subject, p, c: p ? circuitInfo(subject.processor, subject.id) : undefined, verdict: verdictOrReason(subject) }
})

function label(name: string | null | undefined, id: number): string {
  return `${name || 'Unnamed processor'} #${id}`
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { processor, id } = await params
  const d = load(processor, id)
  if (!d) return {}
  const title = label(d.p?.name, d.subject.id)
  if (typeof d.verdict === 'string') return { title: `${title} · Zhen`, robots: { index: false } }
  return pageMeta(`${title}: ${LEVEL_TEXT[d.verdict.level]}`, d.verdict.findings.map((f) => f.title).join('. ').slice(0, 200), pathFor(d.subject))
}

export default async function CircuitPage({ params }: { params: Params }) {
  const { processor, id } = await params
  const d = load(processor, id)
  if (!d) notFound()
  if (`/c/${processor}/${id}` !== pathFor(d.subject)) permanentRedirect(pathFor(d.subject))
  const { subject, p, c } = d
  const name = label(p?.name, subject.id)
  const procHref = pathFor({ kind: 'processor', address: subject.processor })
  const asOf = holdersAsOf()

  return (
    <VerdictPage
      crumbs={[{ label: 'Check', href: '/check' }, { label: p?.name || 'Processor', href: procHref }, { label: `#${subject.id}` }]}
      title={name}
      sub={p ? `TapeOut name ${subject.id}.2.${p.idx} on X Layer` : `Circuit ${subject.id} on X Layer`}
      verdict={d.verdict}
      apiHref={`/api/v1/check?processor=${subject.processor}&id=${subject.id}`}
      facts={[
        { label: 'Processor', value: <Addr value={subject.processor} href={procHref} /> },
        {
          label: 'Holder',
          value: c?.owner ? (
            <>
              <Addr value={c.owner} />
              {asOf ? <span className="vp__note"> at block {asOf.toLocaleString('en-US')}</span> : null}
            </>
          ) : (
            'Unknown'
          ),
        },
        {
          label: 'Netlist',
          value: c?.netlistId ? <Addr value={c.netlistId} href={pathFor({ kind: 'netlist', netlistId: c.netlistId })} /> : 'Not read',
        },
        { label: 'Gates', value: c?.gateCount != null ? c.gateCount.toLocaleString('en-US') : 'Unknown' },
      ]}
    />
  )
}

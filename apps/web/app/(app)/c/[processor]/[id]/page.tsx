import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { BadgePanel } from '@/components/BadgePanel'
import { Addr, VerdictPage } from '@/components/VerdictPage'
import { findingText, levelText } from '@/components/VerdictView'
import { i18n } from '@/lib/i18n'
import type { Address } from 'viem'
import { badgeConfig } from '@/lib/badge-signer'
import { circuitSubject } from '@/lib/badge-typed'
import { badgeable, pathFor, verdictOrReason } from '@/lib/public-verdict'
import { readBadge, readFee } from '@/lib/registry'
import { XLAYER_EXPLORER } from '@/lib/registry-abi'
import { circuitInfo, holdersAsOf, processorInfo } from '@/lib/records'
import { pageMeta } from '@/lib/share'
import type { T } from '@/lib/lang'
import { parseSubject } from '@/lib/subject'

export const dynamic = 'force-dynamic'

type Params = Promise<{ processor: string; id: string }>

const load = cache((processor: string, id: string) => {
  const subject = parseSubject(new URLSearchParams({ processor, id }))
  if (typeof subject === 'string' || subject.kind !== 'circuit') return undefined
  const p = processorInfo(subject.processor)
  return { subject, p, c: p ? circuitInfo(subject.processor, subject.id) : undefined, verdict: verdictOrReason(subject) }
})

function label(name: string | null | undefined, id: number, t: T): string {
  return `${name || t('Unnamed processor', '未命名处理器')} #${id}`
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { processor, id } = await params
  const { lang, t } = await i18n()
  const d = load(processor, id)
  if (!d) return {}
  const title = label(d.p?.name, d.subject.id, t)
  if (typeof d.verdict === 'string') return { title: `${title} · Zhen`, robots: { index: false } }
  return pageMeta(`${title}${t(': ', '：')}${levelText(d.verdict.level, lang)}`, d.verdict.findings.map((f) => findingText(f.title, lang)).join(t('. ', '。')).slice(0, 200), pathFor(d.subject), lang)
}

export default async function CircuitPage({ params }: { params: Params }) {
  const { processor, id } = await params
  const { lang, t, l } = await i18n()
  const d = load(processor, id)
  if (!d) notFound()
  if (`/c/${processor}/${id}` !== pathFor(d.subject)) permanentRedirect(l(pathFor(d.subject)))
  const { subject, p, c } = d
  const name = label(p?.name, subject.id, t)
  const procHref = pathFor({ kind: 'processor', address: subject.processor })
  const asOf = holdersAsOf()
  // Both read X Layer; neither waits for the other.
  const [badge, fee] = await Promise.all([p ? readBadge(circuitSubject(subject.processor as Address, subject.id)) : undefined, readFee()])

  return (
    <VerdictPage
      crumbs={[{ label: t('Check', '检查'), href: '/check' }, { label: p?.name || t('Processor', '处理器'), href: procHref }, { label: `#${subject.id}` }]}
      title={name}
      sub={p ? t(`TapeOut name ${subject.id}.2.${p.idx} on X Layer`, `X Layer 上的 TapeOut 名称 ${subject.id}.2.${p.idx}`) : t(`Circuit ${subject.id} on X Layer`, `X Layer 上的电路 ${subject.id}`)}
      verdict={d.verdict}
      factsTitle={t('This circuit', '这个电路')}
      apiHref={`/api/v1/check?processor=${subject.processor}&id=${subject.id}`}
      lang={lang}
      badge={
        p ? (
          <BadgePanel
            lang={lang}
            badge={badge}
            canRecord={badgeConfig() !== null && badgeable(subject)}
            request={{ processor: subject.processor, id: subject.id }}
            kind="circuit"
            explorer={XLAYER_EXPLORER}
          fee={fee}
            currentLevel={typeof d.verdict === 'string' ? undefined : d.verdict.level}
          />
        ) : null
      }
      facts={[
        { label: t('Processor', '处理器'), value: <Addr value={subject.processor} href={procHref} lang={lang} /> },
        {
          label: t('Holder', '持有者'),
          value: c?.owner ? (
            <>
              <Addr value={c.owner} lang={lang} />
              {asOf ? <span className="vp__note"> {t('at block', '截至区块')} {asOf.toLocaleString('en-US')}</span> : null}
            </>
          ) : (
            t('Unknown', '未知')
          ),
        },
        {
          label: t('Netlist', '网表'),
          value: c?.netlistId ? <Addr value={c.netlistId} href={pathFor({ kind: 'netlist', netlistId: c.netlistId })} lang={lang} /> : t('Not read', '未读取'),
        },
        { label: t('Gates', '门数'), value: c?.gateCount != null ? c.gateCount.toLocaleString('en-US') : t('Unknown', '未知') },
      ]}
    />
  )
}

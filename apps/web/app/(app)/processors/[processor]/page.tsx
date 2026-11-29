import type { Metadata } from 'next'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { cache, Suspense } from 'react'
import { BadgePanel } from '@/components/BadgePanel'
import { Addr, Pager, RecordList, VerdictPage } from '@/components/VerdictPage'
import { SidePanelSkeleton } from '@/components/VerdictSkeleton'
import { findingText, verdictHeadline } from '@/components/VerdictView'
import { WatchButton } from '@/components/WatchButton'
import { GetAlertsButton } from '@/components/GetAlertsButton'
import { i18n } from '@/lib/i18n'
import type { Lang } from '@/lib/lang'
import type { Verdict } from '@zhen/indexer'
import type { Address } from 'viem'
import { badgeConfig } from '@/lib/badge-signer'
import { processorSubject } from '@/lib/badge-typed'
import { verdictOrReasonLive } from '@/lib/live-chain'
import { badgeable, isVerdictBadgeable, pathFor } from '@/lib/public-verdict'
import { readBadge, readFee } from '@/lib/registry'
import { XLAYER_EXPLORER } from '@/lib/registry-abi'
import { PAGE_SIZE, pageParam, processorCircuits, processorInfo } from '@/lib/records'
import { pageMeta } from '@/lib/share'
import { parseSubject } from '@/lib/subject'

export const dynamic = 'force-dynamic'

type Params = Promise<{ processor: string }>
type Search = Promise<Record<string, string | string[] | undefined>>

const load = cache(async (processor: string) => {
  const subject = parseSubject(new URLSearchParams({ processor }))
  if (typeof subject === 'string' || subject.kind !== 'processor') return undefined
  const res = await verdictOrReasonLive(subject)
  return { subject, p: processorInfo(subject.address), liveProc: res.processor, verdict: res.verdict }
})

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { processor } = await params
  const { lang, t } = await i18n()
  const d = await load(processor)
  if (!d) return {}
  const title = (d.p ?? d.liveProc)?.name || t('Processor', '处理器')
  if (typeof d.verdict === 'string') return { title: `Zhen | ${title}`, robots: { index: false } }
  return pageMeta(`${title}${t(' processor', ' 处理器')}${t(': ', '：')}${verdictHeadline(d.verdict, lang)}`, d.verdict.findings.map((f) => findingText(f.title, lang)).join(t('. ', '。')).slice(0, 200), pathFor(d.subject), lang)
}

async function ProcessorBadgeSlot({
  address,
  lang,
  canRecord,
  currentLevel,
}: {
  address: string
  lang: Lang
  canRecord: boolean
  currentLevel: Verdict['level'] | undefined
}) {
  const [badge, fee] = await Promise.all([readBadge(processorSubject(address as Address)), readFee()])
  return (
    <BadgePanel
      lang={lang}
      badge={badge}
      canRecord={canRecord}
      request={{ processor: address }}
      kind="processor"
      explorer={XLAYER_EXPLORER}
      fee={fee}
      currentLevel={currentLevel}
    />
  )
}

export default async function ProcessorPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { processor } = await params
  const { lang, t, l } = await i18n()
  const d = await load(processor)
  if (!d) notFound()
  const base = pathFor(d.subject)
  if (`/processors/${processor}` !== base) permanentRedirect(l(base))
  const { subject } = d
  const p = d.p ?? d.liveProc
  // Not a processor: show what the address holds and deployed instead.
  if (!p) redirect(l(`/a/${subject.address}`))
  const page = pageParam((await searchParams).page)
  const rows = d.p ? processorCircuits(subject.address, page) : []
  const canRecordLive = typeof d.verdict !== 'string' && isVerdictBadgeable(d.verdict)

  return (
    <VerdictPage
      crumbs={[{ label: t('Check', '检查'), href: '/check' }, { label: p?.name || t('Processor', '处理器') }]}
      title={p?.name || t('Unnamed processor', '未命名处理器')}
      sub={p ? t(`Processor ${p.idx} in the TapeOut factory on X Layer`, `X Layer 上 TapeOut 工厂的第 ${p.idx} 号处理器`) : t('Processor on X Layer', 'X Layer 上的处理器')}
      verdict={d.verdict}
      factsTitle={t('This processor', '这个处理器')}
      apiHref={`/api/v1/check?processor=${subject.address}`}
      lang={lang}
      action={
        <>
          <WatchButton
            lang={lang}
            target={`processor:${subject.address}`}
            label={p?.name || subject.address.slice(0, 10)}
            addedAtBlock={typeof d.verdict === 'string' ? undefined : d.verdict.checkedAtBlock}
          />
          <GetAlertsButton lang={lang} targets={[`processor:${subject.address}`]} />
        </>
      }
      badge={
        <Suspense fallback={<SidePanelSkeleton />}>
          <ProcessorBadgeSlot
            address={subject.address}
            lang={lang}
            canRecord={badgeConfig() !== null && (badgeable(subject) || canRecordLive)}
            currentLevel={typeof d.verdict === 'string' ? undefined : d.verdict.level}
          />
        </Suspense>
      }
      facts={[
        { label: t('Address', '地址'), value: <Addr value={subject.address} lang={lang} /> },
        { label: t('Deployer', '部署者'), value: p?.creator ? <Addr value={p.creator} lang={lang} /> : t('Not indexed yet', '还未索引') },
        { label: t('Created at block', '创建区块'), value: p?.createdBlock != null ? p.createdBlock.toLocaleString('en-US') : t('Not indexed yet', '还未索引') },
        { label: t('Circuits', '电路'), value: p ? p.circuits.toLocaleString('en-US') : t('None indexed', '未索引') },
      ]}
    >
      {p && p.circuits > 0 ? (
        <RecordList
          id="circuits-h"
          title={t('Circuits on this processor', '这个处理器上的电路')}
          note={t(
            'Open a circuit for its own verdict. The count beside each one is how many other circuits in the index carry the same netlist.',
            '打开一个电路查看它的检查结果。旁边的数字是索引中还有多少个电路带有相同的网表。',
          )}
          lang={lang}
          rows={rows.map((r) => ({
            key: String(r.id),
            href: pathFor({ kind: 'circuit', processor: r.processor, id: r.id }),
            label: `#${r.id}`,
            sub: `${r.id}.2.${r.idx}`,
            ...(r.shared > 0 ? { tag: t(`Netlist shared by ${r.shared.toLocaleString('en-US')} more`, `另有 ${r.shared.toLocaleString('en-US')} 个电路网表相同`) } : {}),
          }))}
          pager={<Pager base={base} page={page} total={p.circuits} size={PAGE_SIZE} lang={lang} />}
        />
      ) : null}
    </VerdictPage>
  )
}

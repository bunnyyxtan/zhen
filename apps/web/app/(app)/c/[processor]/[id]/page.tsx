import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache, Suspense } from 'react'
import { BadgePanel } from '@/components/BadgePanel'
import { Addr, RecordList, VerdictPage } from '@/components/VerdictPage'
import { SidePanelSkeleton } from '@/components/VerdictSkeleton'
import { findingText, verdictHeadline } from '@/components/VerdictView'
import { WatchButton } from '@/components/WatchButton'
import { GetAlertsButton } from '@/components/GetAlertsButton'
import { i18n } from '@/lib/i18n'
import type { Address } from 'viem'
import { badgeConfig } from '@/lib/badge-signer'
import { circuitSubject } from '@/lib/badge-typed'
import { bytesMetrics, verdictOrReasonLive } from '@/lib/live-chain'
import { badgeable, isVerdictBadgeable, pathFor } from '@/lib/public-verdict'
import { readBadge, readFee } from '@/lib/registry'
import { XLAYER_EXPLORER } from '@/lib/registry-abi'
import { circuitInfo, circuitPodTask, earlierCopyId, holdersAsOf, netlistMetrics, processorInfo, twinCircuits } from '@/lib/records'
import { pageMeta } from '@/lib/share'
import type { Lang, T } from '@/lib/lang'
import type { Verdict } from '@zhen/indexer'
import { parseSubject } from '@/lib/subject'

export const dynamic = 'force-dynamic'

type Params = Promise<{ processor: string; id: string }>

const load = cache(async (processor: string, id: string) => {
  const subject = parseSubject(new URLSearchParams({ processor, id }))
  if (typeof subject === 'string' || subject.kind !== 'circuit') return undefined
  const p = processorInfo(subject.processor)
  const res = await verdictOrReasonLive(subject)
  return { subject, p, c: p ? circuitInfo(subject.processor, subject.id) : undefined, verdict: res.verdict, liveProc: res.processor, liveCirc: res.circuit }
})

function label(name: string | null | undefined, id: number, t: T): string {
  return `${name || t('Unnamed processor', '未命名处理器')} #${id}`
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { processor, id } = await params
  const { lang, t } = await i18n()
  const d = await load(processor, id)
  if (!d) return {}
  const title = label(d.p?.name ?? d.liveProc?.name, d.subject.id, t)
  if (typeof d.verdict === 'string') return { title: `Zhen | ${title}`, robots: { index: false } }
  return pageMeta(`${title}${t(': ', '：')}${verdictHeadline(d.verdict, lang)}`, d.verdict.findings.map((f) => findingText(f.title, lang)).join(t('. ', '。')).slice(0, 200), pathFor(d.subject), lang)
}

async function CircuitBadgeSlot({
  processor,
  id,
  lang,
  canRecord,
  currentLevel,
}: {
  processor: string
  id: number
  lang: Lang
  canRecord: boolean
  currentLevel: Verdict['level'] | undefined
}) {
  const [badge, fee] = await Promise.all([readBadge(circuitSubject(processor as Address, id)), readFee()])
  return (
    <BadgePanel
      lang={lang}
      badge={badge}
      canRecord={canRecord}
      request={{ processor, id }}
      kind="circuit"
      explorer={XLAYER_EXPLORER}
      fee={fee}
      currentLevel={currentLevel}
    />
  )
}

export default async function CircuitPage({ params }: { params: Params }) {
  const { processor, id } = await params
  const { lang, t, l } = await i18n()
  const d = await load(processor, id)
  if (!d) notFound()
  if (`/c/${processor}/${id}` !== pathFor(d.subject)) permanentRedirect(l(pathFor(d.subject)))
  const { subject, liveProc, liveCirc } = d
  const p = d.p ?? liveProc
  const nid = d.c?.netlistId ?? liveCirc?.netlistId ?? null
  const owner = d.c?.owner ?? liveCirc?.owner ?? null
  const gateCount = d.c?.gateCount ?? liveCirc?.gateCount ?? null
  const m = d.c?.netlistId
    ? netlistMetrics(d.c.netlistId)
    : liveCirc
      ? bytesMetrics(liveCirc.bytes, liveCirc.nIn, liveCirc.nOut, liveCirc.hasRef)
      : undefined
  const podTask = circuitPodTask(subject.processor, subject.id)
  const earlierId = nid ? earlierCopyId(subject.processor, subject.id, nid) : undefined
  const twins = !podTask && nid ? twinCircuits(nid, liveCirc?.fpHash) : []
  const name = label(p?.name, subject.id, t)
  const procHref = pathFor({ kind: 'processor', address: subject.processor })
  const asOf = liveCirc ? undefined : holdersAsOf()
  const canRecordLive = typeof d.verdict !== 'string' && isVerdictBadgeable(d.verdict)

  return (
    <VerdictPage
      crumbs={[{ label: t('Check', '检查'), href: '/check' }, { label: p?.name || t('Processor', '处理器'), href: procHref }, { label: `#${subject.id}` }]}
      title={name}
      sub={p ? t(`TapeOut name ${subject.id}.2.${p.idx} on X Layer`, `X Layer 上的 TapeOut 名称 ${subject.id}.2.${p.idx}`) : t(`Circuit ${subject.id} on X Layer`, `X Layer 上的电路 ${subject.id}`)}
      verdict={d.verdict}
      factsTitle={t('This circuit', '这个电路')}
      apiHref={`/api/v1/check?processor=${subject.processor}&id=${subject.id}`}
      lang={lang}
      action={
        <>
          <WatchButton
            lang={lang}
            target={p ? `${subject.id}.2.${p.idx}` : `${subject.processor}#${subject.id}`}
            label={name}
            addedAtBlock={typeof d.verdict === 'string' ? undefined : d.verdict.checkedAtBlock}
          />
          <GetAlertsButton lang={lang} targets={[p ? `${subject.id}.2.${p.idx}` : `${subject.processor}#${subject.id}`]} />
        </>
      }
      badge={
        p ? (
          <Suspense fallback={<SidePanelSkeleton />}>
            <CircuitBadgeSlot
              processor={subject.processor}
              id={subject.id}
              lang={lang}
              canRecord={badgeConfig() !== null && (badgeable(subject) || canRecordLive)}
              currentLevel={typeof d.verdict === 'string' ? undefined : d.verdict.level}
            />
          </Suspense>
        ) : null
      }
      facts={[
        { label: t('Processor', '处理器'), value: <Addr value={subject.processor} href={procHref} lang={lang} /> },
        {
          label: t('Holder', '持有者'),
          value: owner ? (
            <>
              <Addr value={owner} lang={lang} />
              {asOf ? <span className="vp__note"> {t('at block', '截至区块')} {asOf.toLocaleString('en-US')}</span> : null}
            </>
          ) : (
            t('Unknown', '未知')
          ),
        },
        {
          label: t('Netlist', '网表'),
          value: nid ? <Addr value={nid} href={pathFor({ kind: 'netlist', netlistId: nid })} lang={lang} /> : t('Not read', '未读取'),
        },
        {
          label: t('Gates', '门数'),
          value: m ? (
            <>
              {gateCount != null ? gateCount.toLocaleString('en-US') : (m.nand + m.latch).toLocaleString('en-US')}
              <span className="vp__note">
                {m.refs > 0 && gateCount != null
                  ? t(`built from ${m.refs} referenced circuit${m.refs === 1 ? '' : 's'}; gates counted through the reference`, `由 ${m.refs} 个被引用的电路构成；门数按引用展开计算`)
                  : `${m.nand.toLocaleString('en-US')} NAND · ${m.latch.toLocaleString('en-US')} LATCH${m.refs > 0 ? ` · ${m.refs} REF` : ''}`}
              </span>
            </>
          ) : gateCount != null ? (
            gateCount.toLocaleString('en-US')
          ) : (
            t('Unknown', '未知')
          ),
        },
        ...(m ? [{ label: t('Pins', '引脚'), value: t(`${m.nIn} in, ${m.nOut} out`, `${m.nIn} 个输入，${m.nOut} 个输出`) }] : []),
        ...(m && m.cost != null && m.depth != null
          ? [{ label: t('PoD cost', 'PoD 成本'), value: `C = ${m.cost.toLocaleString('en-US')} · ${t('depth', '深度')} ${m.depth}` }]
          : []),
        ...(podTask
          ? [{ label: t('FabX PoD task', 'FabX PoD 任务'), value: <a href={l(`/pod/${podTask.id}`)}>{podTask.code}</a> }]
          : []),
        ...(earlierId != null
          ? [
              {
                label: t('Origin on processor', '同处理器起点'),
                value: <a href={l(pathFor({ kind: 'circuit', processor: subject.processor, id: earlierId }))}>#{earlierId}</a>,
              },
            ]
          : []),
      ]}
    >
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
            sub: `${r.id}.2.${r.idx}`,
          }))}
        />
      ) : null}
    </VerdictPage>
  )
}

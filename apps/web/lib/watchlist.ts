import 'server-only'
import { KNOWN_PROCESSORS, check, podDesigns, taskRow } from '@zhen/indexer'
import type { Level } from '@zhen/indexer'
import type { Address } from 'viem'
import { circuitSubject, processorSubject } from './badge-typed'
import { indexDb } from './index-db'
import { getLiveDelta } from './live-delta'
import { checkLiveRaw, parseQueryLive } from './live-chain'
import { pathFor, publicVerdict } from './public-verdict'
import { readBadgesMap } from './registry'
import { siteBaseUrl } from './share'

export interface WatchAlert {
  readonly id: string
  readonly kind: 'duplicate' | 'pod-rank' | 'impersonator' | 'live-mint' | 'badge'
  readonly severity: 'info' | 'caution' | 'danger'
  readonly target: string
  readonly title: string
  readonly detail: string
  readonly href: string
  readonly block: number
}

export interface WatchStatus {
  readonly target: string
  readonly kind: 'circuit' | 'processor' | 'task' | 'address'
  readonly label: string
  readonly href: string
  readonly level: Level
  readonly checkedAtBlock: number
  readonly reuseCount?: number
  readonly bestCost?: number | null
  readonly leaderCircuitId?: number | null
  readonly lookalikeCount?: number
  readonly badgeActive?: boolean
  readonly summary: string
}

export interface WatchReport {
  readonly generatedAt: string
  readonly snapshotBlock: number
  readonly liveHeadBlock: number | null
  readonly items: readonly WatchStatus[]
  readonly alerts: readonly WatchAlert[]
}

const POD = Object.keys(KNOWN_PROCESSORS)[0]!
const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

export async function evaluateWatchlist(rawTargets: readonly string[]): Promise<WatchReport> {
  const db = indexDb()
  const delta = await getLiveDelta()
  const targets = [...new Set(rawTargets.map((s) => s.trim()).filter(Boolean))].slice(0, 20)

  const items: WatchStatus[] = []
  const alerts: WatchAlert[] = []
  const badgeSubjects: { idx: number; hex: `0x${string}` }[] = []

  const podNameRow = db.prepare('SELECT name FROM processors WHERE address = ?').get(POD) as { name: string | null } | undefined
  const podNameNorm = podNameRow?.name?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? 'fabgenisis'

  for (const raw of targets) {
    const taskMatch = /^task:(\d{1,4})$/i.exec(raw)
    if (taskMatch) {
      const taskId = Number(taskMatch[1])
      const t = taskRow(db, taskId)
      const designs = podDesigns(db, taskId).filter((d) => d.passes && d.cost !== null)
      const best = designs.length > 0 ? designs.reduce((a, b) => (b.cost! < a.cost! ? b : a), designs[0]!) : undefined
      const liveMatches = delta.newPodCircuits.filter((c) => {
        const net = db.prepare('SELECT 1 FROM pod_designs WHERE task_id = ? AND netlist_id = ?').get(taskId, c.netlistId)
        return Boolean(net)
      })
      items.push({
        target: `task:${taskId}`,
        kind: 'task',
        label: t.name,
        href: `/pod/${taskId}`,
        level: 'clear',
        checkedAtBlock: delta.snapshotBlock,
        bestCost: best?.cost ?? null,
        leaderCircuitId: best?.firstId ?? null,
        summary: best
          ? `Leader #${best.firstId} (C = ${best.cost!.toLocaleString('en-US')}) across ${designs.length} passing designs`
          : `No passing revealed designs yet`,
      })
      if (best) {
        alerts.push({
          id: `task-${taskId}-${best.firstId}`,
          kind: 'pod-rank',
          severity: 'info',
          target: `task:${taskId}`,
          title: `${t.name}: current leader #${best.firstId} at C = ${best.cost!.toLocaleString('en-US')}`,
          detail: `${designs.length} passing designs revealed; ties go to block ${best.firstStart.toLocaleString('en-US')}.`,
          href: `/pod/${taskId}`,
          block: delta.snapshotBlock,
        })
      }
      for (const m of liveMatches) {
        alerts.push({
          id: `task-${taskId}-live-${m.id}`,
          kind: 'live-mint',
          severity: 'info',
          target: `task:${taskId}`,
          title: `${t.name}: new post-snapshot circuit #${m.id} shares a task netlist`,
          detail: `Minted on FAB-Genisis after snapshot block ${delta.snapshotBlock.toLocaleString('en-US')}.`,
          href: pathFor({ kind: 'circuit', processor: m.processor, id: m.id }),
          block: delta.headBlock ?? delta.snapshotBlock,
        })
      }
      continue
    }

    const addrMatch = /^address:(0x[0-9a-fA-F]{40})$/i.exec(raw)
    if (addrMatch) {
      const addr = addrMatch[1]!.toLowerCase()
      const held = db
        .prepare('SELECT processor, id FROM circuits WHERE owner = ? AND missing IS NULL ORDER BY indexed_block DESC LIMIT 20')
        .all(addr) as { processor: string; id: number }[]
      let issues = 0
      for (const h of held) {
        const v = publicVerdict(check(db, { kind: 'circuit', processor: h.processor, id: h.id }))
        if (v.level !== 'clear') issues += 1
      }
      items.push({
        target: `address:${addr}`,
        kind: 'address',
        label: `Wallet ${short(addr)}`,
        href: `/a/${addr}`,
        level: issues > 0 ? 'caution' : 'clear',
        checkedAtBlock: delta.snapshotBlock,
        summary: `${held.length} held circuits checked (${issues} with provenance or PoD notices)`,
      })
      continue
    }

    const cleaned = raw.replace(/^processor:/i, '')
    const subject = await parseQueryLive(cleaned)
    if (typeof subject === 'string' || subject.kind === 'netlist') continue

    try {
      const res = await checkLiveRaw(subject)
      const v = publicVerdict(res.verdict)
      if (subject.kind === 'circuit') {
        const procRow = db.prepare('SELECT name, idx FROM processors WHERE address = ?').get(subject.processor) as
          | { name: string | null; idx: number }
          | undefined
        const circRow = db.prepare('SELECT netlist_id FROM circuits WHERE processor = ? AND id = ?').get(subject.processor, subject.id) as
          | { netlist_id: string | null }
          | undefined
        const nid = circRow?.netlist_id ?? res.circuit?.netlistId
        const liveMatches = nid ? delta.newPodCircuits.filter((c) => c.netlistId === nid && !(c.processor === subject.processor && c.id === subject.id)) : []
        const prov = v.findings.find((f) => ['ORIGIN', 'DUPLICATE', 'COMMON_TEMPLATE', 'REFERENCE_DESIGN'].includes(f.code))
        const pod = v.findings.find((f) => f.code.startsWith('POD_'))
        const reuseCount = Number(prov?.data.reuseCount ?? prov?.data.circuits ?? 0) + liveMatches.length
        const bestCost = typeof pod?.data.bestCost === 'number' ? pod.data.bestCost : null
        const leaderCircuitId =
          typeof (pod?.data.leader as { firstId?: number } | undefined)?.firstId === 'number'
            ? (pod!.data.leader as { firstId: number }).firstId
            : null

        const itemIdx = items.length
        items.push({
          target: raw,
          kind: 'circuit',
          label: `${procRow?.name ?? res.processor?.name ?? short(subject.processor)} #${subject.id}`,
          href: pathFor(subject),
          level: v.level,
          checkedAtBlock: v.checkedAtBlock,
          reuseCount,
          bestCost,
          leaderCircuitId,
          summary: v.findings[0]?.title ?? 'Checked',
        })
        badgeSubjects.push({ idx: itemIdx, hex: circuitSubject(subject.processor as Address, subject.id) })

        if (prov?.code === 'ORIGIN' && reuseCount > 0) {
          alerts.push({
            id: `origin-${subject.processor}-${subject.id}-${reuseCount}`,
            kind: 'duplicate',
            severity: 'caution',
            target: raw,
            title: `${items[itemIdx]!.label}: ${reuseCount.toLocaleString('en-US')} later circuits share this netlist`,
            detail: prov.detail,
            href: pathFor(subject),
            block: v.checkedAtBlock,
          })
        }
        if (pod && (pod.code === 'POD_TIE_LOST' || pod.code === 'POD_NOT_BEST' || pod.code === 'POD_FAILS_VECTORS')) {
          alerts.push({
            id: `pod-${subject.processor}-${subject.id}-${pod.code}`,
            kind: 'pod-rank',
            severity: 'caution',
            target: raw,
            title: `${items[itemIdx]!.label}: ${pod.title}`,
            detail: pod.detail,
            href: pathFor(subject),
            block: v.checkedAtBlock,
          })
        }
        for (const lm of liveMatches) {
          alerts.push({
            id: `live-dup-${subject.processor}-${subject.id}-${lm.id}`,
            kind: 'live-mint',
            severity: 'caution',
            target: raw,
            title: `${items[itemIdx]!.label}: post-snapshot duplicate #${lm.id} detected live`,
            detail: `Minted on FAB-Genisis after block ${delta.snapshotBlock.toLocaleString('en-US')}.`,
            href: pathFor({ kind: 'circuit', processor: lm.processor, id: lm.id }),
            block: delta.headBlock ?? v.checkedAtBlock,
          })
        }
      } else {
        const procRow = db.prepare('SELECT name, idx FROM processors WHERE address = ?').get(subject.address) as
          | { name: string | null; idx: number }
          | undefined
        const imp = v.findings.find((f) => f.code === 'IMPERSONATES_KNOWN')
        const shared = v.findings.find((f) => ['OFFICIAL_PROCESSOR', 'NAME_SHARED_EARLIER', 'NAME_SHARED_LATER'].includes(f.code))
        const others = Array.isArray(shared?.data.others) ? shared.data.others.length : 0
        const liveImpersonators =
          subject.address === POD
            ? delta.newProcessors.filter((np) => (np.name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '') === podNameNorm)
            : []
        const itemIdx = items.length
        items.push({
          target: raw,
          kind: 'processor',
          label: procRow?.name ?? res.processor?.name ?? short(subject.address),
          href: pathFor(subject),
          level: v.level,
          checkedAtBlock: v.checkedAtBlock,
          lookalikeCount: others + liveImpersonators.length,
          summary: v.findings[0]?.title ?? 'Checked',
        })
        badgeSubjects.push({ idx: itemIdx, hex: processorSubject(subject.address as Address) })
        if (imp) {
          alerts.push({
            id: `imp-${subject.address}`,
            kind: 'impersonator',
            severity: 'danger',
            target: raw,
            title: `${items[itemIdx]!.label}: ${imp.title}`,
            detail: imp.detail,
            href: pathFor(subject),
            block: v.checkedAtBlock,
          })
        }
        for (const lp of liveImpersonators) {
          alerts.push({
            id: `live-imp-${lp.address}`,
            kind: 'impersonator',
            severity: 'danger',
            target: raw,
            title: `Live look-alike processor #${lp.idx} (${lp.name ?? 'FAB-Genisis'}) deployed`,
            detail: `Address ${lp.address} appeared after snapshot block ${delta.snapshotBlock.toLocaleString('en-US')}.`,
            href: pathFor({ kind: 'processor', address: lp.address }),
            block: delta.headBlock ?? v.checkedAtBlock,
          })
        }
      }
    } catch {
      // Skip unresolved targets so one bad entry never breaks the rest of the watchlist.
    }
  }

  if (badgeSubjects.length > 0) {
    const badges = await readBadgesMap(badgeSubjects.map((b) => b.hex))
    for (const b of badgeSubjects) {
      const live = badges.get(b.hex)
      if (live !== undefined) {
        const cur = items[b.idx]!
        items[b.idx] = { ...cur, badgeActive: Boolean(live && live.active && !live.revoked) }
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    snapshotBlock: delta.snapshotBlock,
    liveHeadBlock: delta.headBlock,
    items,
    alerts,
  }
}

const escXml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

export function renderWatchRss(report: WatchReport, targetsQuery: string): string {
  const base = siteBaseUrl()
  const selfUrl = `${base}/api/v1/watch?targets=${encodeURIComponent(targetsQuery)}&format=rss`
  const itemsXml = report.alerts
    .map(
      (a) => `    <item>
      <title>${escXml(`[${a.severity.toUpperCase()}] ${a.title}`)}</title>
      <link>${escXml(`${base}${a.href}`)}</link>
      <guid isPermaLink="false">${escXml(a.id)}</guid>
      <pubDate>${new Date(report.generatedAt).toUTCString()}</pubDate>
      <description>${escXml(`${a.detail} (X Layer block ${a.block.toLocaleString('en-US')})`)}</description>
    </item>`,
    )
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Zhen Watchlist Alerts</title>
    <link>${escXml(selfUrl)}</link>
    <description>Live provenance, PoD rank, and impersonator alerts for TapeOut on X Layer (block ${report.liveHeadBlock ?? report.snapshotBlock}).</description>
    <lastBuildDate>${new Date(report.generatedAt).toUTCString()}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`
}

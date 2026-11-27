import 'server-only'
import { KNOWN_PROCESSORS, check, podDesigns, taskRow } from '@zhen/indexer'
import type { Level } from '@zhen/indexer'
import type { Address } from 'viem'
import { keccak256, toBytes } from 'viem'
import { circuitSubject, processorSubject } from './badge-typed'
import { indexDb } from './index-db'
import { checkLiveRaw, parseQueryLive } from './live-chain'
import { getLiveDelta } from './live-delta'
import { pathFor, publicVerdict } from './public-verdict'
import { readBadgesMap } from './registry'
import { siteBaseUrl } from './share'

export interface AlertSide {
  readonly role: 'watched' | 'matched'
  readonly label: string
  readonly ref: string
  readonly block: number | null
  readonly metric: string
  readonly actorLabel?: string
  readonly actor?: string | null
  readonly href: string
}

/** What happened, so the bot can word it in either language. English `why`/`title` stay for the website and webhooks. */
export type AlertVariant =
  | 'reuse'
  | 'earlier-origin'
  | 'live-duplicate'
  | 'task-leader'
  | 'task-live-match'
  | 'pod-flag'
  | 'name-lookalike'
  | 'name-lookalike-live'
  | 'creator-lookalike-live'
  | 'proc-lookalike-live'
  | 'proc-impersonates'
  | 'test'

export interface WatchAlert {
  readonly id: string
  readonly kind: 'duplicate' | 'pod-rank' | 'impersonator' | 'live-mint' | 'badge'
  readonly variant?: AlertVariant
  readonly facts?: Readonly<Record<string, string | number>>
  readonly severity: 'info' | 'caution' | 'danger'
  readonly target: string
  readonly title: string
  readonly why: string
  readonly detail: string
  readonly left: AlertSide
  readonly right: AlertSide
  readonly href: string
  readonly url: string
  readonly block: number
  readonly test?: boolean
}

export interface WatchStatus {
  readonly target: string
  readonly kind: 'circuit' | 'processor' | 'task' | 'address' | 'name'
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

export interface ResolvedWatchTarget {
  readonly target: string
  readonly label: string
  readonly kind: 'circuit' | 'processor' | 'task' | 'address' | 'name'
}

const POD = Object.keys(KNOWN_PROCESSORS)[0]!
const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`
const normName = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export function stableAlertId(kind: WatchAlert['kind'], canonicalTarget: string, matchKey: string): string {
  const hash = keccak256(toBytes(`${kind}:${canonicalTarget.toLowerCase()}:${matchKey.toLowerCase()}`))
  return `ev_${hash.slice(2, 26)}`
}

/**
 * Normalizes a user-supplied watch target:
 * - circuit dot-name (1056.2.323) or 0x...#80
 * - task:100
 * - 0x... address (auto-detects processor vs creator/holder wallet)
 * - quoted or plain name ("FAB-Genisis", "GC-100", name:fabgenisis)
 */
export async function resolveWatchTargetInput(rawInput: string): Promise<ResolvedWatchTarget | null> {
  const stripped = rawInput.trim().replace(/^["'“”]+|["'“”]+$/g, '').trim()
  if (!stripped) return null

  const db = indexDb()

  const taskMatch = /^task:(\d{1,4})$/i.exec(stripped)
  if (taskMatch) {
    const taskId = Number(taskMatch[1])
    try {
      const t = taskRow(db, taskId)
      return { target: `task:${taskId}`, label: t.name || `Task #${taskId}`, kind: 'task' }
    } catch {
      return { target: `task:${taskId}`, label: `Task #${taskId}`, kind: 'task' }
    }
  }

  const addrPrefix = /^address:(0x[0-9a-fA-F]{40})$/i.exec(stripped)
  if (addrPrefix) {
    const a = addrPrefix[1]!.toLowerCase()
    return { target: `address:${a}`, label: `Wallet ${short(a)}`, kind: 'address' }
  }

  const procPrefix = /^processor:(0x[0-9a-fA-F]{40})$/i.exec(stripped)
  if (procPrefix) {
    const a = procPrefix[1]!.toLowerCase()
    const procRow = db.prepare('SELECT name, idx FROM processors WHERE address = ?').get(a) as
      | { name: string | null; idx: number }
      | undefined
    return {
      target: `processor:${a}`,
      label: procRow?.name ? `${procRow.name} (#${procRow.idx})` : `Processor ${short(a)}`,
      kind: 'processor',
    }
  }

  const bareAddr = /^(0x[0-9a-fA-F]{40})$/.exec(stripped)
  if (bareAddr) {
    const a = bareAddr[1]!.toLowerCase()
    const procRow = db.prepare('SELECT name, idx FROM processors WHERE address = ?').get(a) as
      | { name: string | null; idx: number }
      | undefined
    if (procRow) {
      return {
        target: `processor:${a}`,
        label: procRow.name ? `${procRow.name} (#${procRow.idx})` : `Processor ${short(a)}`,
        kind: 'processor',
      }
    }
    return { target: `address:${a}`, label: `Wallet ${short(a)}`, kind: 'address' }
  }

  const subject = await parseQueryLive(stripped)
  if (typeof subject !== 'string') {
    if (subject.kind === 'circuit') {
      const procRow = db.prepare('SELECT name, idx FROM processors WHERE address = ?').get(subject.processor) as
        | { name: string | null; idx: number }
        | undefined
      const dot = procRow ? `${subject.id}.2.${procRow.idx}` : `${subject.processor}#${subject.id}`
      const label = procRow?.name ? `${procRow.name} #${subject.id}` : dot
      return { target: dot, label, kind: 'circuit' }
    }
    if (subject.kind === 'processor') {
      const procRow = db.prepare('SELECT name, idx FROM processors WHERE address = ?').get(subject.address) as
        | { name: string | null; idx: number }
        | undefined
      return {
        target: `processor:${subject.address}`,
        label: procRow?.name ? `${procRow.name} (#${procRow.idx})` : `Processor ${short(subject.address)}`,
        kind: 'processor',
      }
    }
  }

  const nameRaw = stripped.replace(/^name:/i, '').trim()
  if (!nameRaw || nameRaw.length > 64) return null

  const taskByName = db
    .prepare('SELECT id, name FROM pod_tasks WHERE LOWER(name) = LOWER(?) LIMIT 1')
    .get(nameRaw) as { id: number; name: string } | undefined
  if (taskByName) {
    return { target: `task:${taskByName.id}`, label: taskByName.name, kind: 'task' }
  }

  const norm = normName(nameRaw)
  if (!norm) return null
  return { target: `name:${norm}`, label: nameRaw, kind: 'name' }
}

interface ProcSnapshotRow {
  address: string
  idx: number
  name: string | null
  name_norm: string | null
  creator: string | null
  created_block: number | null
}

function findLookalikesForProcessor(
  db: ReturnType<typeof indexDb>,
  baseProc: ProcSnapshotRow,
  liveProcessors: readonly { idx: number; address: string; name: string | null }[],
): {
  snapshotLookalikes: ProcSnapshotRow[]
  liveLookalikes: readonly { idx: number; address: string; name: string | null }[]
} {
  const norm = baseProc.name_norm ?? (baseProc.name ? normName(baseProc.name) : '')
  if (!norm) return { snapshotLookalikes: [], liveLookalikes: [] }

  const allSameName = db
    .prepare('SELECT address, idx, name, name_norm, creator, created_block FROM processors WHERE name_norm = ? ORDER BY idx ASC')
    .all(norm) as unknown as ProcSnapshotRow[]

  const canonicalCreator = (baseProc.creator ?? allSameName[0]?.creator ?? '').toLowerCase()
  const snapshotLookalikes = allSameName.filter(
    (p) => p.address.toLowerCase() !== baseProc.address.toLowerCase() && (p.creator ?? '').toLowerCase() !== canonicalCreator,
  )
  const liveLookalikes = liveProcessors.filter((np) => normName(np.name ?? '') === norm)
  return { snapshotLookalikes, liveLookalikes }
}

export async function evaluateWatchlist(rawTargets: readonly string[]): Promise<WatchReport> {
  const db = indexDb()
  const delta = await getLiveDelta()
  const base = siteBaseUrl()
  const targets = [...new Set(rawTargets.map((s) => s.trim()).filter(Boolean))].slice(0, 20)

  const items: WatchStatus[] = []
  const alerts: WatchAlert[] = []
  const badgeSubjects: { idx: number; hex: `0x${string}` }[] = []
  const seenIds = new Set<string>()

  const pushAlert = (a: Omit<WatchAlert, 'url'>): void => {
    if (seenIds.has(a.id)) return
    seenIds.add(a.id)
    alerts.push({ ...a, url: `${base}${a.href}` })
  }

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
        const href = `/pod/${taskId}`
        pushAlert({
          id: stableAlertId('pod-rank', `task:${taskId}`, `leader-${best.firstId}-${best.cost}`),
          kind: 'pod-rank',
          severity: 'info',
          target: `task:${taskId}`,
          title: `${t.name}: current leader #${best.firstId} at C = ${best.cost!.toLocaleString('en-US')}`,
          why: `Circuit #${best.firstId} leads ${t.name} at cost C = ${best.cost!.toLocaleString('en-US')} across ${designs.length} passing designs.`,
          variant: 'task-leader',
          facts: { task: t.name, leader: best.firstId, cost: best.cost!, designs: designs.length },
          detail: `${designs.length} passing designs revealed; ties go to block ${best.firstStart.toLocaleString('en-US')}.`,
          left: {
            role: 'watched',
            label: `${t.name} task`,
            ref: `task:${taskId}`,
            block: delta.snapshotBlock,
            metric: `${designs.length} passing`,
            href,
          },
          right: {
            role: 'matched',
            label: `FAB-Genisis #${best.firstId}`,
            ref: `${best.firstId}.2.323`,
            block: best.firstStart,
            metric: `C = ${best.cost!.toLocaleString('en-US')}`,
            href: pathFor({ kind: 'circuit', processor: POD, id: best.firstId }),
          },
          href,
          block: delta.snapshotBlock,
        })
      }
      for (const m of liveMatches) {
        const href = pathFor({ kind: 'circuit', processor: m.processor, id: m.id })
        pushAlert({
          id: stableAlertId('live-mint', `task:${taskId}`, `live-${m.id}`),
          kind: 'live-mint',
          severity: 'info',
          target: `task:${taskId}`,
          title: `${t.name}: new post-snapshot circuit #${m.id} shares a task netlist`,
          why: `A newly taped-out circuit (#${m.id}) matches an existing passing netlist for ${t.name}.`,
          variant: 'task-live-match',
          facts: { task: t.name, id: m.id },
          detail: `Minted on FAB-Genisis after snapshot block ${delta.snapshotBlock.toLocaleString('en-US')}.`,
          left: {
            role: 'watched',
            label: `${t.name} leader`,
            ref: best ? `${best.firstId}.2.323` : `task:${taskId}`,
            block: best?.firstStart ?? delta.snapshotBlock,
            metric: best?.cost != null ? `C = ${best.cost.toLocaleString('en-US')}` : 'Task baseline',
            href: `/pod/${taskId}`,
          },
          right: {
            role: 'matched',
            label: `FAB-Genisis #${m.id}`,
            ref: `${m.id}.2.323`,
            block: delta.headBlock ?? delta.snapshotBlock,
            metric: 'Post-snapshot mint',
            actorLabel: 'Holder',
            actor: m.owner,
            href,
          },
          href,
          block: delta.headBlock ?? delta.snapshotBlock,
        })
      }
      continue
    }

    const nameMatch = /^name:([a-z0-9]+)$/i.exec(raw)
    if (nameMatch) {
      const norm = nameMatch[1]!.toLowerCase()
      const procs = db
        .prepare('SELECT address, idx, name, name_norm, creator, created_block FROM processors WHERE name_norm = ? ORDER BY idx ASC')
        .all(norm) as unknown as ProcSnapshotRow[]
      const canonical = procs[0]
      const { snapshotLookalikes, liveLookalikes } = canonical
        ? findLookalikesForProcessor(db, canonical, delta.newProcessors)
        : { snapshotLookalikes: [], liveLookalikes: delta.newProcessors.filter((np) => normName(np.name ?? '') === norm) }

      const totalAlerts = snapshotLookalikes.length + liveLookalikes.length
      const href = canonical ? pathFor({ kind: 'processor', address: canonical.address }) : '/processors'
      items.push({
        target: `name:${norm}`,
        kind: 'name',
        label: canonical?.name ?? norm,
        href,
        level: totalAlerts > 0 ? 'danger' : 'clear',
        checkedAtBlock: delta.snapshotBlock,
        lookalikeCount: totalAlerts,
        summary: canonical
          ? `${procs.length} processor(s) named ${canonical.name ?? norm} (${totalAlerts} from other deployers)`
          : `Watching processor name "${norm}" (${liveLookalikes.length} live matches)`,
      })

      for (const lp of snapshotLookalikes.slice(0, 5)) {
        const lpHref = pathFor({ kind: 'processor', address: lp.address })
        pushAlert({
          id: stableAlertId('impersonator', `name:${norm}`, lp.address),
          kind: 'impersonator',
          severity: 'danger',
          target: `name:${norm}`,
          title: `Look-alike processor #${lp.idx} (${lp.name ?? norm}) from another deployer`,
          why: `Processor #${lp.idx} uses the same name "${lp.name ?? norm}" as #${canonical!.idx} but was deployed by a different wallet.`,
          variant: 'name-lookalike',
          facts: { name: lp.name ?? norm },
          detail: `Deployer ${short(lp.creator ?? lp.address)} differs from canonical deployer ${short(canonical!.creator ?? canonical!.address)}.`,
          left: {
            role: 'watched',
            label: `${canonical!.name ?? norm} (#${canonical!.idx})`,
            ref: short(canonical!.address),
            block: canonical!.created_block,
            metric: 'Earliest deployer',
            actorLabel: 'Deployer',
            actor: canonical!.creator,
            href,
          },
          right: {
            role: 'matched',
            label: `${lp.name ?? norm} (#${lp.idx})`,
            ref: short(lp.address),
            block: lp.created_block,
            metric: 'Different deployer',
            actorLabel: 'Deployer',
            actor: lp.creator,
            href: lpHref,
          },
          href: lpHref,
          block: lp.created_block ?? delta.snapshotBlock,
        })
      }

      for (const lp of liveLookalikes) {
        const lpHref = pathFor({ kind: 'processor', address: lp.address })
        pushAlert({
          id: stableAlertId('impersonator', `name:${norm}`, `live-${lp.address}`),
          kind: 'impersonator',
          severity: 'danger',
          target: `name:${norm}`,
          title: `Live look-alike processor #${lp.idx} (${lp.name ?? norm}) deployed`,
          why: `A new processor #${lp.idx} sharing the name "${lp.name ?? norm}" was deployed on X Layer after the snapshot.`,
          variant: 'name-lookalike-live',
          facts: { name: lp.name ?? norm },
          detail: `Address ${lp.address} appeared after snapshot block ${delta.snapshotBlock.toLocaleString('en-US')}.`,
          left: {
            role: 'watched',
            label: canonical ? `${canonical.name ?? norm} (#${canonical.idx})` : `Name "${norm}"`,
            ref: canonical ? short(canonical.address) : `name:${norm}`,
            block: canonical?.created_block ?? delta.snapshotBlock,
            metric: 'Watched baseline',
            actorLabel: 'Deployer',
            actor: canonical?.creator ?? null,
            href,
          },
          right: {
            role: 'matched',
            label: `${lp.name ?? norm} (#${lp.idx})`,
            ref: short(lp.address),
            block: delta.headBlock ?? delta.snapshotBlock,
            metric: 'Post-snapshot deploy',
            href: lpHref,
          },
          href: lpHref,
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
      const deployed = db
        .prepare('SELECT address, idx, name, name_norm, creator, created_block FROM processors WHERE LOWER(creator) = ? ORDER BY idx ASC LIMIT 10')
        .all(addr) as unknown as ProcSnapshotRow[]

      let issues = 0
      for (const h of held) {
        const v = publicVerdict(check(db, { kind: 'circuit', processor: h.processor, id: h.id }))
        if (v.level !== 'clear') issues += 1
      }

      for (const dp of deployed) {
        const { snapshotLookalikes, liveLookalikes } = findLookalikesForProcessor(db, dp, delta.newProcessors)
        if (snapshotLookalikes.length > 0 || liveLookalikes.length > 0) issues += 1
        for (const lp of liveLookalikes) {
          const lpHref = pathFor({ kind: 'processor', address: lp.address })
          pushAlert({
            id: stableAlertId('impersonator', `address:${addr}`, `live-${lp.address}`),
            kind: 'impersonator',
            severity: 'danger',
            target: `address:${addr}`,
            title: `Look-alike processor #${lp.idx} (${lp.name ?? dp.name ?? 'Unnamed'}) deployed`,
            why: `A new processor #${lp.idx} uses the same name as ${dp.name ?? `#${dp.idx}`} deployed by ${short(addr)}.`,
            variant: 'creator-lookalike-live',
            facts: { name: dp.name ?? lp.name ?? 'Processor' },
            detail: `Address ${lp.address} appeared after snapshot block ${delta.snapshotBlock.toLocaleString('en-US')}.`,
            left: {
              role: 'watched',
              label: `${dp.name ?? 'Processor'} (#${dp.idx})`,
              ref: short(dp.address),
              block: dp.created_block,
              metric: 'Creator processor',
              actorLabel: 'Deployer',
              actor: addr,
              href: pathFor({ kind: 'processor', address: dp.address }),
            },
            right: {
              role: 'matched',
              label: `${lp.name ?? 'Processor'} (#${lp.idx})`,
              ref: short(lp.address),
              block: delta.headBlock ?? delta.snapshotBlock,
              metric: 'Post-snapshot look-alike',
              href: lpHref,
            },
            href: lpHref,
            block: delta.headBlock ?? delta.snapshotBlock,
          })
        }
      }

      items.push({
        target: `address:${addr}`,
        kind: 'address',
        label: `Wallet ${short(addr)}`,
        href: `/a/${addr}`,
        level: issues > 0 ? 'caution' : 'clear',
        checkedAtBlock: delta.snapshotBlock,
        summary: `${held.length} held circuits & ${deployed.length} deployed processors checked (${issues} notices)`,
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
        const circRow = db
          .prepare('SELECT netlist_id, owner, gate_count, indexed_block FROM circuits WHERE processor = ? AND id = ?')
          .get(subject.processor, subject.id) as
          | { netlist_id: string | null; owner: string | null; gate_count: number | null; indexed_block: number }
          | undefined
        const nid = circRow?.netlist_id ?? res.circuit?.netlistId
        const liveMatches = nid
          ? delta.newPodCircuits.filter((c) => c.netlistId === nid && !(c.processor === subject.processor && c.id === subject.id))
          : []
        const prov = v.findings.find((f) => ['ORIGIN', 'DUPLICATE', 'COMMON_TEMPLATE', 'REFERENCE_DESIGN'].includes(f.code))
        const pod = v.findings.find((f) => f.code.startsWith('POD_'))
        const reuseCount = Number(prov?.data.reuseCount ?? prov?.data.circuits ?? 0) + liveMatches.length
        const bestCost = typeof pod?.data.bestCost === 'number' ? pod.data.bestCost : null
        const leaderCircuitId =
          typeof (pod?.data.leader as { firstId?: number } | undefined)?.firstId === 'number'
            ? (pod!.data.leader as { firstId: number }).firstId
            : null

        const itemIdx = items.length
        const label = `${procRow?.name ?? res.processor?.name ?? short(subject.processor)} #${subject.id}`
        const watchedRef = procRow ? `${subject.id}.2.${procRow.idx}` : `${subject.processor}#${subject.id}`
        const gatesMetric =
          circRow?.gate_count != null
            ? `${circRow.gate_count.toLocaleString('en-US')} gates`
            : bestCost != null
              ? `C = ${bestCost.toLocaleString('en-US')}`
              : 'Netlist matched'

        items.push({
          target: raw,
          kind: 'circuit',
          label,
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
          const latestCopy = nid
            ? (db
                .prepare(
                  `SELECT c.processor, c.id, c.owner, c.gate_count, c.indexed_block, p.name, p.idx
               FROM circuits c JOIN processors p ON p.address = c.processor
               WHERE c.netlist_id = ? AND NOT (c.processor = ? AND c.id = ?)
               ORDER BY c.indexed_block DESC LIMIT 1`,
                )
                .get(nid, subject.processor, subject.id) as
                | {
                    processor: string
                    id: number
                    owner: string | null
                    gate_count: number | null
                    indexed_block: number
                    name: string | null
                    idx: number
                  }
                | undefined)
            : undefined
          const matchHref = latestCopy ? pathFor({ kind: 'circuit', processor: latestCopy.processor, id: latestCopy.id }) : pathFor(subject)
          pushAlert({
            id: stableAlertId('duplicate', `${subject.processor}#${subject.id}`, `reuses-${reuseCount}`),
            kind: 'duplicate',
            severity: 'caution',
            target: raw,
            title: `${label}: ${reuseCount.toLocaleString('en-US')} later circuits share this netlist`,
            why: `${reuseCount.toLocaleString('en-US')} later circuits on X Layer carry the exact same netlist bytes as ${label}.`,
            variant: 'reuse',
            facts: { count: reuseCount },
            detail: prov.detail,
            left: {
              role: 'watched',
              label,
              ref: watchedRef,
              block: circRow?.indexed_block ?? v.checkedAtBlock,
              metric: gatesMetric,
              actorLabel: 'Holder',
              actor: circRow?.owner ?? res.circuit?.owner ?? null,
              href: pathFor(subject),
            },
            right: latestCopy
              ? {
                  role: 'matched',
                  label: `${latestCopy.name ?? short(latestCopy.processor)} #${latestCopy.id}`,
                  ref: `${latestCopy.id}.2.${latestCopy.idx}`,
                  block: latestCopy.indexed_block,
                  metric:
                    latestCopy.gate_count != null
                      ? `${latestCopy.gate_count.toLocaleString('en-US')} gates (same netlist)`
                      : 'Same netlist',
                  actorLabel: 'Holder',
                  actor: latestCopy.owner,
                  href: matchHref,
                }
              : {
                  role: 'matched',
                  label: `${reuseCount} later copies`,
                  ref: nid ? short(nid) : watchedRef,
                  block: v.checkedAtBlock,
                  metric: 'Same netlist bytes',
                  href: pathFor(subject),
                },
            href: pathFor(subject),
            block: v.checkedAtBlock,
          })
        }

        if (prov?.code === 'DUPLICATE') {
          const originProc = typeof prov.data.originProcessor === 'string' ? prov.data.originProcessor : null
          const originId = typeof prov.data.originId === 'number' ? prov.data.originId : null
          const originProcRow = originProc
            ? (db.prepare('SELECT name, idx FROM processors WHERE address = ?').get(originProc) as { name: string | null; idx: number } | undefined)
            : undefined
          const originHref = originProc && originId != null ? pathFor({ kind: 'circuit', processor: originProc, id: originId }) : pathFor(subject)
          pushAlert({
            id: stableAlertId('duplicate', `${subject.processor}#${subject.id}`, `dup-${originProc ?? ''}-${originId ?? ''}`),
            kind: 'duplicate',
            severity: 'caution',
            target: raw,
            title: `${label}: matches earlier circuit ${originId != null ? `#${originId}` : ''}`,
            why: `${label} reuses the exact netlist bytes of earlier circuit ${originId != null ? `#${originId}` : 'on X Layer'}.`,
            variant: 'earlier-origin',
            facts: { label },
            detail: prov.detail,
            left: {
              role: 'watched',
              label,
              ref: watchedRef,
              block: circRow?.indexed_block ?? v.checkedAtBlock,
              metric: gatesMetric,
              actorLabel: 'Holder',
              actor: circRow?.owner ?? res.circuit?.owner ?? null,
              href: pathFor(subject),
            },
            right: {
              role: 'matched',
              label: originId != null ? `${originProcRow?.name ?? 'Origin'} #${originId}` : 'Earlier tape-out',
              ref: originProcRow && originId != null ? `${originId}.2.${originProcRow.idx}` : nid ? short(nid) : watchedRef,
              block: null,
              metric: 'Earlier netlist origin',
              href: originHref,
            },
            href: pathFor(subject),
            block: v.checkedAtBlock,
          })
        }

        if (pod && (pod.code === 'POD_TIE_LOST' || pod.code === 'POD_NOT_BEST' || pod.code === 'POD_FAILS_VECTORS')) {
          const leaderHref = leaderCircuitId != null ? pathFor({ kind: 'circuit', processor: POD, id: leaderCircuitId }) : pathFor(subject)
          pushAlert({
            id: stableAlertId('pod-rank', `${subject.processor}#${subject.id}`, pod.code),
            kind: 'pod-rank',
            severity: 'caution',
            target: raw,
            title: `${label}: ${pod.title}`,
            why: `${label} is flagged with ${pod.code.replace('POD_', '').toLowerCase().replace(/_/g, ' ')} on its FabX PoD task.`,
            variant: 'pod-flag',
            facts: { flag: pod.title },
            detail: pod.detail,
            left: {
              role: 'watched',
              label,
              ref: watchedRef,
              block: circRow?.indexed_block ?? v.checkedAtBlock,
              metric: gatesMetric,
              actorLabel: 'Holder',
              actor: circRow?.owner ?? res.circuit?.owner ?? null,
              href: pathFor(subject),
            },
            right: {
              role: 'matched',
              label: leaderCircuitId != null ? `Task leader #${leaderCircuitId}` : 'Task leader',
              ref: leaderCircuitId != null ? `${leaderCircuitId}.2.323` : 'FabX PoD',
              block: null,
              metric: bestCost != null ? `C = ${bestCost.toLocaleString('en-US')}` : pod.title,
              href: leaderHref,
            },
            href: pathFor(subject),
            block: v.checkedAtBlock,
          })
        }

        for (const lm of liveMatches) {
          const matchHref = pathFor({ kind: 'circuit', processor: lm.processor, id: lm.id })
          pushAlert({
            id: stableAlertId('live-mint', `${subject.processor}#${subject.id}`, `live-${lm.id}`),
            kind: 'live-mint',
            severity: 'caution',
            target: raw,
            title: `${label}: post-snapshot duplicate #${lm.id} detected live`,
            why: `A newly taped-out circuit (#${lm.id}) shares the exact netlist bytes of ${label}.`,
            variant: 'live-duplicate',
            facts: { id: lm.id },
            detail: `Minted on FAB-Genisis after block ${delta.snapshotBlock.toLocaleString('en-US')}.`,
            left: {
              role: 'watched',
              label,
              ref: watchedRef,
              block: circRow?.indexed_block ?? v.checkedAtBlock,
              metric: gatesMetric,
              actorLabel: 'Holder',
              actor: circRow?.owner ?? res.circuit?.owner ?? null,
              href: pathFor(subject),
            },
            right: {
              role: 'matched',
              label: `FAB-Genisis #${lm.id}`,
              ref: `${lm.id}.2.323`,
              block: delta.headBlock ?? v.checkedAtBlock,
              metric: 'Same netlist (live)',
              actorLabel: 'Holder',
              actor: lm.owner,
              href: matchHref,
            },
            href: matchHref,
            block: delta.headBlock ?? v.checkedAtBlock,
          })
        }
      } else {
        const procRow = db
          .prepare('SELECT address, idx, name, name_norm, creator, created_block FROM processors WHERE address = ?')
          .get(subject.address) as ProcSnapshotRow | undefined
        const imp = v.findings.find((f) => f.code === 'IMPERSONATES_KNOWN')
        const shared = v.findings.find((f) => ['OFFICIAL_PROCESSOR', 'NAME_SHARED_EARLIER', 'NAME_SHARED_LATER'].includes(f.code))
        const others = Array.isArray(shared?.data.others) ? shared.data.others.length : 0
        const { liveLookalikes } = procRow
          ? findLookalikesForProcessor(db, procRow, delta.newProcessors)
          : { liveLookalikes: [] }

        const label = procRow?.name ?? res.processor?.name ?? short(subject.address)
        const itemIdx = items.length
        items.push({
          target: raw,
          kind: 'processor',
          label,
          href: pathFor(subject),
          level: v.level,
          checkedAtBlock: v.checkedAtBlock,
          lookalikeCount: others + liveLookalikes.length,
          summary: v.findings[0]?.title ?? 'Checked',
        })
        badgeSubjects.push({ idx: itemIdx, hex: processorSubject(subject.address as Address) })
        if (imp) {
          pushAlert({
            id: stableAlertId('impersonator', `processor:${subject.address}`, 'snapshot-imp'),
            kind: 'impersonator',
            severity: 'danger',
            target: raw,
            title: `${label}: ${imp.title}`,
            why: `${label} reuses a known processor name from a different deployer wallet on X Layer.`,
            variant: 'proc-impersonates',
            facts: { name: label },
            detail: imp.detail,
            left: {
              role: 'watched',
              label: `${label} (#${procRow?.idx ?? '?'})`,
              ref: short(subject.address),
              block: procRow?.created_block ?? v.checkedAtBlock,
              metric: 'Watched processor',
              actorLabel: 'Deployer',
              actor: procRow?.creator ?? res.processor?.creator ?? null,
              href: pathFor(subject),
            },
            right: {
              role: 'matched',
              label: 'FAB-Genisis (#323)',
              ref: short(POD),
              block: null,
              metric: 'Canonical deployer',
              href: pathFor({ kind: 'processor', address: POD }),
            },
            href: pathFor(subject),
            block: v.checkedAtBlock,
          })
        }
        for (const lp of liveLookalikes) {
          const lpHref = pathFor({ kind: 'processor', address: lp.address })
          pushAlert({
            id: stableAlertId('impersonator', `processor:${subject.address}`, `live-${lp.address}`),
            kind: 'impersonator',
            severity: 'danger',
            target: raw,
            title: `Live look-alike processor #${lp.idx} (${lp.name ?? label}) deployed`,
            why: `A new processor #${lp.idx} using the name "${lp.name ?? label}" was deployed on X Layer after the snapshot.`,
            variant: 'proc-lookalike-live',
            facts: { name: lp.name ?? label },
            detail: `Address ${lp.address} appeared after snapshot block ${delta.snapshotBlock.toLocaleString('en-US')}.`,
            left: {
              role: 'watched',
              label: `${label} (#${procRow?.idx ?? '?'})`,
              ref: short(subject.address),
              block: procRow?.created_block ?? v.checkedAtBlock,
              metric: 'Watched processor',
              actorLabel: 'Deployer',
              actor: procRow?.creator ?? res.processor?.creator ?? null,
              href: pathFor(subject),
            },
            right: {
              role: 'matched',
              label: `${lp.name ?? label} (#${lp.idx})`,
              ref: short(lp.address),
              block: delta.headBlock ?? v.checkedAtBlock,
              metric: 'Post-snapshot deploy',
              href: lpHref,
            },
            href: lpHref,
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
      <link>${escXml(a.url)}</link>
      <guid isPermaLink="false">${escXml(a.id)}</guid>
      <pubDate>${new Date(report.generatedAt).toUTCString()}</pubDate>
      <description>${escXml(`${a.why} Watched: ${a.left.label} (${a.left.ref}) vs Flagged: ${a.right.label} (${a.right.ref}). Block ${a.block.toLocaleString('en-US')}.`)}</description>
    </item>`,
    )
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Zhen Watchlist Alerts</title>
    <link>${escXml(selfUrl)}</link>
    <description>Live provenance, PoD rank, and same-name, different-deployer alerts for TapeOut on X Layer (block ${report.liveHeadBlock ?? report.snapshotBlock}).</description>
    <lastBuildDate>${new Date(report.generatedAt).toUTCString()}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`
}

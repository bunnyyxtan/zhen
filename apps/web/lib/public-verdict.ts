import 'server-only'
import { check, NotIndexedError } from '@zhen/indexer'
import type { Subject, Verdict } from '@zhen/indexer'
import { indexDb } from './index-db'

/** GC-098 disclosure is pending with FabX; this finding stays out of every public view and API answer until then. */
export const HIDDEN_CODES: ReadonlySet<string> = new Set(['POD_WEAK_VECTORS'])

const RANK = { info: 0, caution: 1, danger: 2 } as const

/**
 * The verdict as the public sees it: hidden findings removed and the level taken from what is left, so a page never
 * says "Worth a closer look" without a visible reason. verdictHash still covers the full engine verdict (what a badge
 * signs), so it is the same hash the badge API returns.
 */
export function publicVerdict(v: Verdict): Verdict {
  const findings = v.findings.filter((f) => !HIDDEN_CODES.has(f.code))
  if (findings.length === v.findings.length) return v
  const worst = Math.max(0, ...findings.map((f) => RANK[f.severity]))
  return { ...v, findings, level: worst === 2 ? 'danger' : worst === 1 ? 'caution' : 'clear' }
}

/** Run a check against the snapshot and return its public form. Throws NotIndexedError like `check`. */
export function publicCheck(subject: Subject): Verdict {
  return publicVerdict(check(indexDb(), subject))
}

/** The public verdict, or a sentence for a page to show when the subject is newer than the snapshot. */
export function verdictOrReason(subject: Subject): Verdict | string {
  try {
    return publicCheck(subject)
  } catch (e) {
    if (!(e instanceof NotIndexedError)) throw e
    const row = indexDb().prepare("SELECT value FROM meta WHERE key = 'last_sync_block'").get() as { value: string } | undefined
    const block = row ? Number(row.value).toLocaleString('en-US') : 'the last sync'
    return `${e.message}. The index was read at X Layer block ${block}; anything created after that shows up on the next refresh.`
  }
}

/** Findings that disqualify a circuit or processor from receiving a seller badge. */
export const NON_BADGEABLE_CODES: ReadonlySet<string> = new Set([
  ...HIDDEN_CODES,
  'DUPLICATE',
  'COMMON_TEMPLATE',
  'REFERENCE_DESIGN',
  'ALREADY_TAPED_OUT',
  'POD_FAILS_VECTORS',
  'POD_INELIGIBLE_REF',
  'POD_REFERENCE_COST',
])

/**
 * Whether a seller may record a badge for this subject: an origin circuit or non-impersonating processor whose
 * full verdict is not danger and carries no disqualifying finding. The sign API applies the same rule.
 */
export function isVerdictBadgeable(v: Verdict): boolean {
  return v.level !== 'danger' && !v.findings.some((f) => NON_BADGEABLE_CODES.has(f.code))
}

/**
 * Whether a seller may record a badge for this subject from the snapshot.
 */
export function badgeable(subject: Subject): boolean {
  if (subject.kind === 'netlist') return false
  try {
    return isVerdictBadgeable(check(indexDb(), subject))
  } catch {
    return false
  }
}

/** Canonical page for a subject: /c/<processor>/<id>, /p/<processor>, /n/<netlistId>, all lowercase. */
export function pathFor(subject: Subject): string {
  if (subject.kind === 'circuit') return `/c/${subject.processor.toLowerCase()}/${subject.id}`
  if (subject.kind === 'processor') return `/processors/${subject.address.toLowerCase()}`
  return `/n/${subject.netlistId.toLowerCase()}`
}

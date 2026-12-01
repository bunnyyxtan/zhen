import 'server-only'
import type { Subject } from '@zhen/indexer'
import { indexDb } from './index-db'
import { parseQueryLive } from './live-chain'

/** One row of a "did you mean" list: a page to open and two lines of text to tell the rows apart. */
export interface PickOption {
  readonly href: string
  readonly label: string
  readonly sub: string
}

export type SearchOutcome =
  | { readonly kind: 'subject'; readonly subject: Subject }
  | { readonly kind: 'pick'; readonly title: string; readonly options: readonly PickOption[] }
  | { readonly kind: 'error'; readonly message: string }

/** The English message the page translates (see errorText in app/(app)/check/page.tsx). */
export const SEARCH_HELP = 'Try a circuit number like 1056, a TapeOut name like 1056.2.323, a processor name, a pasted link, or a 0x… address.'

const LIVE_NAME_MS = 2500
const MAX_OPTIONS = 12

interface ProcRow {
  address: string
  idx: number
  name: string
}

const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`

/** A pasted Zhen link (or any URL or path with one in it) reduced to the plain query it stands for. */
function fromLink(s: string): string | undefined {
  let path = s
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s)
      path = u.pathname + u.search
    } catch {
      return undefined
    }
  } else if (!s.startsWith('/')) {
    return undefined
  }
  const circuit = /\/c\/(0x[0-9a-fA-F]{40})\/(\d{1,10})/.exec(path)
  if (circuit) return `${circuit[1]} #${circuit[2]}`
  const processor = /\/(?:processors|a)\/(0x[0-9a-fA-F]{40})/.exec(path)
  if (processor) return processor[1]
  const netlist = /\/n\/(0x[0-9a-fA-F]{64})/.exec(path)
  if (netlist) return netlist[1]
  const query = /[?&](?:q|name)=([^&#]+)/.exec(path)
  if (query) {
    try {
      return decodeURIComponent(query[1]!.replace(/\+/g, ' '))
    } catch {
      return undefined
    }
  }
  return undefined
}

function circuitOptions(id: number, rows: readonly ProcRow[]): PickOption[] {
  return rows.map((p) => ({
    href: `/c/${p.address}/${id}`,
    label: `${p.name} #${id}`,
    sub: `${id}.2.${p.idx} · ${short(p.address)}`,
  }))
}

function pickOrSubject(options: PickOption[], onlyOne: Subject | undefined, title: string, none: string): SearchOutcome {
  if (options.length === 0) return { kind: 'error', message: none }
  if (options.length === 1 && onlyOne) return { kind: 'subject', subject: onlyOne }
  return { kind: 'pick', title, options: options.slice(0, MAX_OPTIONS) }
}

/** Every processor whose name is exactly, or else partly, what was typed. */
function processorsNamed(text: string): ProcRow[] {
  const db = indexDb()
  const exact = db.prepare('SELECT address, idx, name FROM processors WHERE lower(name) = lower(?) ORDER BY idx LIMIT 50').all(text) as unknown as ProcRow[]
  if (exact.length > 0) return exact
  const like = `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
  return db.prepare("SELECT address, idx, name FROM processors WHERE lower(name) LIKE lower(?) ESCAPE '\\' ORDER BY idx LIMIT 50").all(like) as unknown as ProcRow[]
}

/**
 * What a visitor types into the check box, resolved to a page, a short pick list, or one clear message. Understands a
 * bare circuit number (1056, #1056), a TapeOut name, an address, a netlist hash, a processor name (with an optional
 * circuit number after it) and a pasted Zhen link. Reads the snapshot only, so it answers in milliseconds; the one live
 * lookup (a TapeOut name newer than the snapshot) is cut off after 2.5 seconds.
 */
export async function resolveSearch(raw: string): Promise<SearchOutcome> {
  let s = raw.trim().slice(0, 300)
  if (!s) return { kind: 'error', message: SEARCH_HELP }
  s = fromLink(s) ?? s

  const known = await Promise.race([parseQueryLive(s), new Promise<string>((done) => setTimeout(() => done(SEARCH_HELP), LIVE_NAME_MS))])
  if (typeof known !== 'string') return { kind: 'subject', subject: known }
  const db = indexDb()

  // A bare circuit number: 1056 or #1056.
  const number = /^#?\s*(\d{1,10})$/.exec(s)
  if (number) {
    const id = Number(number[1])
    const rows = db
      .prepare('SELECT p.address AS address, p.idx AS idx, p.name AS name FROM circuits c JOIN processors p ON p.address = c.processor WHERE c.id = ? ORDER BY p.idx LIMIT 50')
      .all(id) as unknown as ProcRow[]
    return pickOrSubject(
      circuitOptions(id, rows),
      rows[0] ? { kind: 'circuit', processor: rows[0].address, id } : undefined,
      `Circuit #${id} exists on more than one processor. Pick one.`,
      `There is no circuit #${id} in the index yet.`,
    )
  }

  // A processor name, with or without a circuit number after it: FAB-Genisis, FAB-Genisis #1056.
  const named = /^(.*?)[\s#]+(\d{1,10})$/.exec(s)
  const nameText = (named ? named[1]! : s).trim()
  const wantId = named ? Number(named[2]) : undefined
  if (nameText.length >= 2) {
    const procs = processorsNamed(nameText)
    if (wantId !== undefined) {
      const have = procs.filter((p) => db.prepare('SELECT 1 FROM circuits WHERE processor = ? AND id = ?').get(p.address, wantId))
      if (have.length > 0) {
        return pickOrSubject(circuitOptions(wantId, have), { kind: 'circuit', processor: have[0]!.address, id: wantId }, `Circuit #${wantId} on processors named like "${nameText}". Pick one.`, SEARCH_HELP)
      }
    } else if (procs.length > 0) {
      const options: PickOption[] = procs.map((p) => {
        const count = (db.prepare('SELECT count(*) AS n FROM circuits WHERE processor = ?').get(p.address) as unknown as { n: number }).n
        return { href: `/processors/${p.address}`, label: p.name, sub: `${short(p.address)} · ${count.toLocaleString('en-US')} circuits` }
      })
      return pickOrSubject(options, { kind: 'processor', address: procs[0]!.address }, `Processors named like "${nameText}". Pick one.`, SEARCH_HELP)
    }
  }

  return { kind: 'error', message: SEARCH_HELP }
}

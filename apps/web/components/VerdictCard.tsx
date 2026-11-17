'use client'

import { motion, useReducedMotion } from 'motion/react'
import type { Finding, Verdict } from '@zhen/indexer'
import { Mark } from './Mark'

const EASE = [0.16, 1, 0.3, 1] as const

const LEVEL = {
  danger: { text: 'Issues found', className: 'bg-hue text-white' },
  caution: { text: 'Worth a closer look', className: 'bg-hue2/15 text-hue2 ring-1 ring-inset ring-hue2/40' },
  clear: { text: 'No issues found in these checks', className: 'bg-white/[0.06] text-ink ring-1 ring-inset ring-line' },
} as const

const DOT: Record<Finding['severity'], string> = {
  danger: 'bg-hue shadow-[0_0_0_4px_rgba(255,75,43,0.18)]',
  caution: 'bg-hue2 shadow-[0_0_0_4px_rgba(255,138,76,0.16)]',
  info: 'bg-sub',
}

function area(code: string): string {
  if (code.startsWith('POD_')) return 'Mining'
  if (code === 'SAME_FUNCTION') return 'Logic'
  if (code === 'NO_MATCH') return 'Index'
  if (/PROCESSOR|NAME|IMPERSON|DEPLOYER|NO_CIRCUITS/.test(code)) return 'Processor'
  return 'Copies'
}

function subjectLabel(v: Verdict): string {
  const s = v.subject
  const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
  if (s.kind === 'circuit') return `${short(s.processor)} · circuit #${s.id}`
  if (s.kind === 'processor') return `processor ${short(s.address)}`
  return `netlist ${short(s.netlistId)}`
}

export function VerdictCard({ verdict }: { verdict: Verdict }) {
  const reduce = useReducedMotion()
  const level = LEVEL[verdict.level]
  const enter = (i: number) =>
    reduce
      ? {}
      : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.3, delay: 0.06 + i * 0.04, ease: EASE } }

  return (
    <motion.section
      aria-live="polite"
      aria-label="Check result"
      className="w-full rounded-[22px] border border-line bg-card p-5 shadow-[0_40px_120px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-[20px] sm:p-6"
      {...(reduce ? {} : { initial: { opacity: 0, y: 12, scale: 0.99 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 0.4, ease: EASE } })}
    >
      <header className="flex flex-wrap items-center gap-3">
        <Mark size={26} />
        <p className="min-w-0 flex-1 truncate font-mono text-[13px] text-sub">{subjectLabel(verdict)}</p>
        <span className={`rounded-full px-3 py-1 text-[13px] font-medium ${level.className}`}>{level.text}</span>
      </header>

      <ul className="mt-5 flex flex-col gap-2">
        {verdict.findings.map((f, i) => (
          <motion.li key={f.code} {...enter(i)} className="flex gap-4 rounded-[14px] border border-line bg-white/[0.025] px-4 py-3.5">
            <span className={`mt-[7px] size-2.5 shrink-0 rounded-full ${DOT[f.severity]}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="w-[84px] shrink-0 font-mono text-[11px] uppercase tracking-[0.12em] text-faint">{area(f.code)}</span>
                <p className="min-w-0 flex-1 text-[15px] font-medium leading-snug tracking-[-0.01em] text-ink">{f.title}</p>
              </div>
              <p className="mt-1 pl-0 text-[13.5px] leading-relaxed text-sub sm:pl-[96px]">{f.detail}</p>
            </div>
            <span className="sr-only">Severity: {f.severity}</span>
          </motion.li>
        ))}
      </ul>

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[11.5px] text-faint">
        <span>X Layer · block {verdict.checkedAtBlock.toLocaleString('en-US')}</span>
        <span title={verdict.verdictHash}>verdict {verdict.verdictHash.slice(0, 10)}…{verdict.verdictHash.slice(-6)}</span>
      </footer>
    </motion.section>
  )
}

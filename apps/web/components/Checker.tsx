'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { Verdict } from '@zhen/indexer'
import { VerdictCard } from './VerdictCard'

export interface Example {
  readonly label: string
  readonly query: string
}

/** Turn what a buyer pastes into API query params, or explain what is accepted. */
function toParams(raw: string): URLSearchParams | string {
  const s = raw.trim()
  const name = /^(\d{1,10})\.2\.(\d{1,6})$/.exec(s)
  if (name) return new URLSearchParams({ name: s })
  const circuit = /^(0x[0-9a-fA-F]{40})\s*(?:[#/\s]\s*(\d{1,10}))?$/.exec(s)
  if (circuit) return new URLSearchParams(circuit[2] ? { processor: circuit[1]!, id: circuit[2] } : { processor: circuit[1]! })
  if (/^0x[0-9a-fA-F]{64}$/.test(s)) return new URLSearchParams({ netlistId: s })
  return 'Paste a processor address, an address with a circuit id (0x… #1961), or a TapeOut name like 1961.2.323.'
}

// GC-098 disclosure is pending with FabX; keep this finding out of the public UI until then.
const HIDDEN_CODES = new Set(['POD_WEAK_VECTORS'])

export function Checker({ examples }: { examples: readonly Example[] }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  // Bring a new result into view without jumping when it is already visible.
  useEffect(() => {
    if (!verdict) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    resultRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' })
  }, [verdict])

  async function run(input: string) {
    const params = toParams(input)
    if (typeof params === 'string') {
      setError(params)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/v1/check?${params}`)
      const body = (await res.json()) as { ok: boolean; verdict?: Verdict; error?: string }
      if (!body.ok || !body.verdict) throw new Error(body.error ?? 'The check failed. Try again.')
      setVerdict({ ...body.verdict, findings: body.verdict.findings.filter((f) => !HIDDEN_CODES.has(f.code)) })
    } catch (e) {
      setVerdict(null)
      setError(e instanceof Error ? e.message : 'The check failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function handleExample(q: string) {
    setValue(q)
    void run(q)
  }

  return (
    <div className="w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void run(value)
        }}
        className="group flex w-full items-center gap-2 rounded-[18px] border border-line bg-white/[0.035] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-xl transition-[border-color,box-shadow] duration-200 focus-within:border-hue/60 focus-within:shadow-[0_0_0_4px_rgba(255,75,43,0.14)]"
      >
        <label htmlFor="subject" className="sr-only">
          Processor address, circuit or TapeOut name
        </label>
        <input
          id="subject"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="0x87bf…f9a6 #1961  or  1961.2.323"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'subject-error' : undefined}
          className="h-12 min-w-0 flex-1 bg-transparent px-3 font-mono text-[15px] text-ink outline-none placeholder:text-faint"
        />
        <motion.button
          type="submit"
          disabled={busy}
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.97 }}
          transition={{ duration: 0.15 }}
          className="h-12 shrink-0 rounded-[13px] bg-ink px-6 text-[15px] font-semibold text-field transition-colors hover:bg-white disabled:opacity-60"
        >
          {busy ? 'Checking…' : 'Check'}
        </motion.button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[13px] text-faint">Try a real case:</span>
        {examples.map((x) => (
          <motion.button
            key={x.query}
            type="button"
            onClick={() => handleExample(x.query)}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="min-h-9 rounded-full border border-line bg-white/[0.03] px-3.5 text-[13px] text-sub transition-colors hover:border-white/20 hover:text-ink"
          >
            {x.label}
          </motion.button>
        ))}
      </div>

      {error ? (
        <p id="subject-error" role="alert" className="mt-3 text-[13.5px] text-hue2">
          {error}
        </p>
      ) : null}

      <div ref={resultRef} className="mt-6 min-h-[1px] scroll-mb-8">
        <AnimatePresence mode="wait">{verdict ? <VerdictCard key={verdict.verdictHash} verdict={verdict} /> : null}</AnimatePresence>
      </div>
    </div>
  )
}

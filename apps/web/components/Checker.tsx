'use client'

import { useState } from 'react'
import type { Verdict } from '@zhen/indexer'
import { VerdictView } from './VerdictView'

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

interface CheckerProps {
  examples: readonly Example[]
  initial: Verdict
  initialQuery: string
}

/** The live check, drawn as the app window in the hero. */
export function Checker({ examples, initial, initialQuery }: CheckerProps) {
  const [value, setValue] = useState(initialQuery)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<Verdict>(initial)

  async function run(input: string): Promise<void> {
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
      setError(e instanceof Error ? e.message : 'The check failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ui ui-zhen ck">
      <div className="ck__bar">
        <span className="ui-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <label htmlFor="check" className="ck__label">
          Circuit name or processor address
        </label>
        <div className="ck__chips">
          {examples.map((x) => (
            <button
              key={x.query}
              type="button"
              className="ck__chip"
              onClick={() => {
                setValue(x.query)
                void run(x.query)
              }}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <form
        className="ck__form"
        onSubmit={(e) => {
          e.preventDefault()
          void run(value)
        }}
      >
        <div className="ck__row">
          <input
            id="check"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="1961.2.323"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'check-error' : undefined}
          />
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Checking' : 'Check'}
          </button>
        </div>
        {error ? (
          <p id="check-error" role="alert" className="ck__error">
            {error}
          </p>
        ) : null}
      </form>
      <div className="ck__result" aria-live="polite" aria-busy={busy}>
        <VerdictView key={verdict.verdictHash} verdict={verdict} />
      </div>
    </div>
  )
}

import type { Verdict } from '@zhen/indexer'
import { VerdictView } from './VerdictView'

export interface Example {
  readonly label: string
  readonly query: string
}

/** Real subjects from the index, one per kind of result, offered as one-click checks. */
export const EXAMPLES: readonly Example[] = [
  { label: 'A copied circuit', query: '1961.2.323' },
  { label: 'A look-alike processor', query: '0x00586a4c37039acbfc6ac135cadd49367abf390a' },
  { label: 'No public copy', query: '30.2.275' },
]

interface CheckBoxProps {
  examples: readonly Example[]
  value?: string
  error?: string
  /** A verdict to show under the form (the landing page's sample result). */
  verdict?: Verdict
  autoFocus?: boolean
}

/**
 * The check window. A plain GET form to /check, which sends the buyer to the verdict's own page, so every result has
 * a URL that can be shared or linked from a listing. Works without JavaScript.
 */
export function CheckBox({ examples, value = '', error, verdict, autoFocus = false }: CheckBoxProps) {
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
            <a key={x.query} className="ck__chip" href={`/check?q=${encodeURIComponent(x.query)}`}>
              {x.label}
            </a>
          ))}
        </div>
      </div>
      <form className="ck__form" action="/check" method="get" role="search">
        <div className="ck__row">
          <input
            id="check"
            name="q"
            defaultValue={value}
            placeholder="1961.2.323"
            autoComplete="off"
            spellCheck={false}
            required
            autoFocus={autoFocus}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'check-error' : undefined}
          />
          <button type="submit" className="btn btn--primary">
            Check
          </button>
        </div>
        {error ? (
          <p id="check-error" role="alert" className="ck__error">
            {error}
          </p>
        ) : null}
      </form>
      {verdict ? (
        <div className="ck__result">
          <VerdictView verdict={verdict} />
        </div>
      ) : null}
    </div>
  )
}

import type { IndexStats } from '@/lib/stats'
import { fmt } from '@/lib/stats'

/** Shared section frame: one idea per screen, heading first, same edges as the hero. */
function Section({ id, eyebrow, title, intro, children }: { id: string; eyebrow: string; title: string; intro: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mx-auto w-full max-w-[1120px] px-5 py-24 sm:px-8 sm:py-32">
      <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-hue2">{eyebrow}</p>
      <h2 id={`${id}-title`} className="mt-4 max-w-[720px] text-balance text-[34px] font-semibold leading-[1.06] tracking-[-0.035em] sm:text-[48px]">
        {title}
      </h2>
      <p className="mt-5 max-w-[580px] text-pretty text-[17px] leading-relaxed text-sub">{intro}</p>
      <div className="mt-12">{children}</div>
    </section>
  )
}

const CARD = 'rounded-[20px] border border-line bg-card p-6 backdrop-blur-[20px] transition-[transform,border-color] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-white/15'

export function Checks({ s }: { s: IndexStats }) {
  const items = [
    { figure: fmt(s.copiedCircuits), unit: 'circuits', name: 'Exact copies', text: `Only ${fmt(s.uniqueNetlists)} netlists on X Layer are unique. Zhen shows which circuit came first and who holds the copies.` },
    { figure: fmt(s.twinGroups), unit: 'groups', name: 'Rewired twins', text: 'Same behaviour, different wiring. Small circuits are proved equal on their full truth table.' },
    { figure: fmt(s.podDesigns), unit: 'designs', name: 'Mining rank', text: `Every PoD design is run against FabX's own test vectors and ranked by cost. ${fmt(s.podFailing)} fail their task.` },
    { figure: fmt(s.podLookalikes), unit: 'look-alikes', name: 'Processor names', text: `Processors from other wallets that copy the FabX PoD processor's name. ${fmt(s.nameGroups)} names are shared in all.` },
  ]
  return (
    <Section
      id="checks"
      eyebrow="What Zhen checks"
      title="Four questions a seller won't answer for you."
      intro={`Each check runs against the whole TapeOut index on X Layer, ${fmt(s.processors)} processors and ${fmt(s.circuits)} circuits.`}
    >
      <ul className="grid gap-4 sm:grid-cols-2">
        {items.map((x) => (
          <li key={x.name} className={CARD}>
            <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-faint">{x.name}</p>
            <p className="mt-6 flex items-baseline gap-2">
              <span className="text-[44px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums">{x.figure}</span>
              <span className="text-[15px] text-sub">{x.unit}</span>
            </p>
            <p className="mt-4 max-w-[420px] text-[15px] leading-relaxed text-sub">{x.text}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}

export function HowItWorks({ s }: { s: IndexStats }) {
  const steps = [
    { n: '01', name: 'Index', text: `Zhen reads every processor through the TapeOut factory on X Layer, every netlist, its holder and who deployed it. The current snapshot is block ${fmt(s.block)}.` },
    { n: '02', name: 'Fingerprint', text: "Each netlist gets an exact id and a behaviour fingerprint. A seller's netlist is hashed in your browser and never sent to Zhen." },
    { n: '03', name: 'Verdict', text: 'Findings come back with the block they were checked at and a verdict hash, so the same check can be repeated and compared.' },
  ]
  return (
    <Section id="how" eyebrow="How it works" title="Read from the chain, not from the listing." intro="No seller input is trusted. Every finding traces back to a contract call on X Layer or FabX's public task data.">
      <ol className="grid gap-4 md:grid-cols-3">
        {steps.map((x) => (
          <li key={x.n} className={CARD}>
            <p className="font-mono text-[13px] text-hue2">{x.n}</p>
            <p className="mt-5 text-[20px] font-semibold tracking-[-0.02em]">{x.name}</p>
            <p className="mt-3 text-[15px] leading-relaxed text-sub">{x.text}</p>
          </li>
        ))}
      </ol>
    </Section>
  )
}

export function Api() {
  return (
    <Section
      id="api"
      eyebrow="For marketplaces and bots"
      title="The same check, one request away."
      intro="List a circuit next to its verdict, or stop a trade before it settles. The API takes a TapeOut name, a processor, or a netlist hash."
    >
      <div className="overflow-hidden rounded-[20px] border border-line bg-[#0d0b0e]/90">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3">
          <span className="size-2.5 rounded-full bg-white/10" />
          <span className="size-2.5 rounded-full bg-white/10" />
          <span className="size-2.5 rounded-full bg-white/10" />
          <span className="ml-3 font-mono text-[12px] text-faint">GET /api/v1/check</span>
        </div>
        <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-[1.75] text-sub sm:p-6">
          <code>
            <span className="text-faint">$ </span>
            <span className="text-ink">curl</span> <span className="text-hue3">&quot;/api/v1/check?name=1961.2.323&quot;</span>
            {'\n\n'}
            {'{\n  "ok": true,\n  "verdict": {\n    "level": '}
            <span className="text-hue">&quot;danger&quot;</span>
            {',\n    "findings": [{\n      "code": '}
            <span className="text-hue3">&quot;COPY_OF_EARLIER&quot;</span>
            {',\n      "title": '}
            <span className="text-ink">&quot;Copy of circuit #1648, taped out earlier&quot;</span>
            {'\n    }, …],\n    "checkedAtBlock": '}
            <span className="text-ink">76182162</span>
            {',\n    "verdictHash": '}
            <span className="text-hue3">&quot;0x…&quot;</span>
            {'\n  }\n}'}
          </code>
        </pre>
      </div>
    </Section>
  )
}

export function Footer({ s }: { s: IndexStats }) {
  return (
    <footer className="mx-auto w-full max-w-[1120px] border-t border-line px-5 py-10 sm:px-8">
      <div className="flex flex-col gap-4 text-[13px] text-faint sm:flex-row sm:items-center sm:justify-between">
        <p>Built for X Layer TapeOut Accelerate. Not affiliated with TapeOut or FabX.</p>
        <p className="font-mono text-[12px]">
          Index block {fmt(s.block)} · factory 0x1f09…0761 · FabX PoD API
        </p>
      </div>
    </footer>
  )
}

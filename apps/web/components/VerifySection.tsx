import type { Verdict } from '@zhen/indexer'
import { anchorConfig, anchorForVerdict } from '@/lib/anchor-chain'
import type { Lang } from '@/lib/lang'
import { VerifyPanel } from './VerifyPanel'

/**
 * The "Verify this yourself" panel for a public verdict. Renders nothing while anchoring is off (no ZHEN_ANCHOR_ADDRESS),
 * for subjects without a proof, and for live-chain answers newer than the snapshot.
 */
export async function VerifySection({ verdict, lang }: { verdict: Verdict | string; lang: Lang }) {
  if (typeof verdict === 'string' || verdict.subject.kind === 'netlist') return null
  const cfg = anchorConfig()
  const anchored = cfg ? await anchorForVerdict(verdict) : undefined
  if (!cfg || !anchored) return null
  return (
    <VerifyPanel
      lang={lang}
      verdict={{
        subject: verdict.subject,
        level: verdict.level,
        checkedAtBlock: verdict.checkedAtBlock,
        findings: verdict.findings.map((f) => ({ code: f.code, severity: f.severity, title: f.title, detail: f.detail, data: f.data })),
      }}
      proof={anchored.proof}
      anchor={anchored.anchor}
      rpcUrl={cfg.publicRpcUrl}
    />
  )
}

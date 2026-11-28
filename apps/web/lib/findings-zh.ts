// Chinese for the verdict engine's finding text. The engine writes English titles and details; the signed verdict
// hash covers only each finding's code, severity and data, so translating the words at display time changes nothing
// a badge signs. Every English template in packages/indexer/src/verdict.ts has a pattern here
// (packages/indexer/test/findings-zh.test.ts checks this against the snapshot). Text with no pattern stays English.
// Wording follows docs/claims.md: "copy" is 副本 or 相同 (same bytes), never words that accuse the seller.

const SEALED_EN = 'Designs still sealed in a FabX commitment are not visible until revealed.'
const SEALED_ZH = '仍封存在 FabX 承诺中的设计，在公开前看不到。'

const N = '([\\d,]+)'

const CONC = '(?: \\(top 2 wallets hold ([0-9]+)%\\))?'
const concZh = (pct: string | undefined): string => (pct ? `（前 2 个钱包持有 ${pct}%）` : '')
const ADDR = '(0x[0-9a-fA-F]{40})'
const SHORT = '(0x[0-9a-fA-F]{4}…[0-9a-fA-F]{4})'
const LIST = '(.+)'

/** Names the engine prints for known processors. */
const NAMES: Readonly<Record<string, string>> = { 'FabX PoD processor (FAB-Genisis)': 'FabX PoD 处理器 (FAB-Genisis)' }
const name = (s: string): string => NAMES[s] ?? s
const from = (s: string): string => (s.includes('unconfirmed') ? '其他或未确认的部署者' : '其他部署者')
const FROM = '(other deployers|other or unconfirmed deployers|another deployer|another or unconfirmed deployer)'
const KNOWN = '(.+?)'
const ORG = '(circuit #[\\d,]+ on this processor|0x[0-9a-fA-F]{4}…[0-9a-fA-F]{4} #[\\d,]+)'
const orgZh = (s: string): string => s.replace(/^circuit #([\d,]+) on this processor$/, '本处理器上的 #$1')

const RULES: readonly (readonly [RegExp, (m: RegExpExecArray) => string])[] = [
  // name containment, deployer rule, clean-name reason (before the generic Others rule)
  [/^No name conflict found$/, () => '没有发现名称冲突'],
  [/^No other processor shares this name, and its name does not contain a known processor name\.$/, () => '没有其他处理器使用这个名称，它的名称也不包含已知处理器的名称。'],
  [/^Its name contains (.+), from a different deployer$/, (m) => `名称包含 ${m[1]}，但部署者不同`],
  [
    new RegExp(`^The processor named (.+) is ${ADDR}; this one has extra characters in its name and a (deployer that is not confirmed yet|different deployer \\(${SHORT}\\))\\.$`),
    (m) => `名为 ${m[1]} 的处理器是 ${m[2]}；这个处理器的名称多了一些字符，${m[3] === 'deployer that is not confirmed yet' ? '部署者还未确认' : `部署者不同（${m[4]}）`}。`,
  ],
  [new RegExp(`^This deployer also deployed ${N} processors? that reuses? a known name$`), (m) => `同一部署者还部署了 ${m[1]} 个沿用已知名称的处理器`],
  [/^Others: (.+)\. Check the deployer before trusting a name\.$/, (m) => `其他：${m[1]}。信任名称前，请先核对部署者。`],
  [/^Proved on the full truth table\. This circuit was taped out first, so the others may be rewired copies or independent designs\.$/, () => '已在完整真值表上证明。这个电路最先流片，其他的可能是重新接线的副本，也可能是独立设计。'],
  [/^Matched on 16,384 sampled simulation steps\. This circuit was taped out first, so the others may be rewired copies or independent designs\.$/, () => '在 16,384 个抽样模拟步骤上结果一致。这个电路最先流片，其他的可能是重新接线的副本，也可能是独立设计。'],
  // processor names
  [new RegExp(`^This is the ${KNOWN}$`), (m) => `这是 ${name(m[1]!)}`],
  [new RegExp(`^${N} processors? from ${FROM} shares? its name: ${LIST}\\.$`), (m) => `另有 ${m[1]} 个处理器使用同一名称，来自${from(m[2]!)}：${m[3]}。`],
  [/^No other processor shares its name\.$/, () => '没有其他处理器使用这个名称。'],
  [new RegExp(`^Not the ${KNOWN}: same name, different deployer$`), (m) => `不是 ${name(m[1]!)}：名称相同，部署者不同`],
  [new RegExp(`^Same name as ${KNOWN}, different deployer$`), (m) => `与 ${name(m[1]!)} 同名，但部署者不同`],
  [new RegExp(`^Shares its name with the ${KNOWN}$`), (m) => `与 ${name(m[1]!)} 同名`],
  [new RegExp(`^The (?:real|known) one is ${ADDR}, deployed by ${SHORT}\\. This one was deployed by ${SHORT}\\.$`), (m) => `已知处理器是 ${m[1]}，由 ${m[2]} 部署。这个由 ${m[3]} 部署。`],
  [new RegExp(`^The (?:real|known) one is ${ADDR}\\. The deployer of this one is not confirmed yet\\.$`), (m) => `已知处理器是 ${m[1]}。这个的部署者还未确认。`],
  [new RegExp(`^The known processor is ${ADDR}, deployed by ${SHORT}\\. This one was deployed by ${SHORT}\\.$`), (m) => `已知处理器是 ${m[1]}，由 ${m[2]} 部署。这个由 ${m[3]} 部署。`],
  [new RegExp(`^The known processor is ${ADDR}\\. The deployer of this one is not confirmed yet\\.$`), (m) => `已知处理器是 ${m[1]}。这个的部署者还未确认。`],
  [new RegExp(`^Shares its name with ${N} earlier processors? from ${FROM}$`), (m) => `与 ${m[1]} 个更早的处理器同名，来自${from(m[2]!)}`],
  [new RegExp(`^The first is ${ADDR} \\(processor #${N}\\)\\. Names can repeat on TapeOut; check the address\\.$`), (m) => `第一个是 ${m[1]}（处理器 #${m[2]}）。TapeOut 上的名称可以重复，请核对地址。`],
  [new RegExp(`^First to use this name; ${N} later processors? from ${FROM} shares? it$`), (m) => `最先使用这个名称；之后有 ${m[1]} 个处理器同名，来自${from(m[2]!)}`],
  [new RegExp(`^Others: ${LIST}\\.$`), (m) => `其他：${m[1]}。`],
  [new RegExp(`^The same deployer runs ${N} other processors? with this name$`), (m) => `同一部署者还有 ${m[1]} 个同名处理器`],
  [new RegExp(`^Redeploys by ${SHORT}: ${LIST}\\.$`), (m) => `${m[1]} 重新部署的：${m[2]}。`],
  [/^No circuits taped out yet$/, () => '还没有流片的电路'],
  [/^Nothing on this processor has been built\.$/, () => '这个处理器上还没有任何电路。'],
  // provenance: origin, reference designs, common templates, duplicates
  [/^Origin design: first public tape-out on X Layer$/, () => '起源设计：X Layer 上首次公开流片'],
  [/^No other taped-out circuit carries these bytes at this block\.$/, () => '截至当前区块，没有其他已流片电路带有相同字节。'],
  [new RegExp(`^Origin of (.+) reference design \\(C = ${N}\\), reused ${N} times?$`), (m) => `${m[1]} 参考设计的起源流片（C = ${m[2]}），之后被复用 ${m[3]} 次`],
  [
    new RegExp(`^First public tape-out matching (.+)'s reference cost \\(${N}\\); held by ${N} wallets?${CONC}\\.$`),
    (m) => `首次公开流片且匹配 ${m[1]} 的参考成本（${m[2]}）；由 ${m[3]} 个钱包持有${concZh(m[4])}。`,
  ],
  [new RegExp(`^Origin of a common template, reused ${N} times?$`), (m) => `常见模板的起源设计，之后被复用 ${m[1]} 次`],
  [
    new RegExp(`^First public tape-out of a design held by ${N} wallets? across ${N} processors?${CONC}\\.$`),
    (m) => `该设计首次公开流片，目前由 ${m[1]} 个钱包在 ${m[2]} 个处理器上持有${concZh(m[3])}。`,
  ],
  [new RegExp(`^Origin design: first public tape-out, duplicated ${N} times? later$`), (m) => `起源设计：首次公开流片，之后出现 ${m[1]} 个相同设计`],
  [
    new RegExp(`^Taped out before ${N} later circuits? from ${N} wallets? on ${N} processors?${CONC}\\.$`),
    (m) => `早于之后来自 ${m[2]} 个钱包在 ${m[3]} 个处理器上的 ${m[1]} 个电路流片${concZh(m[4])}。`,
  ],
  [new RegExp(`^Known reference design for (.+) \\(C = ${N}\\)$`), (m) => `${m[1]} 的已知参考设计（C = ${m[2]}）`],
  [
    new RegExp(`^Matches (.+)'s reference cost \\(Cref = ${N}\\); first public tape-out was circuit #${N} on this processor\\. Held across ${N} circuits? by ${N} wallets?${CONC}\\.$`),
    (m) => `匹配 ${m[1]} 的参考成本（Cref = ${m[2]}）；首次公开流片为本处理器上的 #${m[3]}。共有 ${m[4]} 个电路、${m[5]} 个钱包持有${concZh(m[6])}。`,
  ],
  [
    new RegExp(`^Matches (.+)'s reference cost \\(Cref = ${N}\\); first public tape-out was ${SHORT} #${N}\\. Held across ${N} circuits? by ${N} wallets?${CONC}\\.$`),
    (m) => `匹配 ${m[1]} 的参考成本（Cref = ${m[2]}）；首次公开流片为 ${m[3]} #${m[4]}。共有 ${m[5]} 个电路、${m[6]} 个钱包持有${concZh(m[7])}。`,
  ],
  [new RegExp(`^Common template held by ${N} wallets?$`), (m) => `常见模板，共有 ${m[1]} 个钱包持有`],
  [
    new RegExp(`^Shared across ${N} circuits? on ${N} processors?${CONC}; first public tape-out was circuit #${N} on this processor\\. Likely a public starter or reference circuit\\.$`),
    (m) => `在 ${m[2]} 个处理器上共有 ${m[1]} 个电路复用${concZh(m[3])}；首次公开流片为本处理器上的 #${m[4]}。属于常见的公开起始或示例电路。`,
  ],
  [
    new RegExp(`^Shared across ${N} circuits? on ${N} processors?${CONC}; first public tape-out was ${SHORT} #${N}\\. Likely a public starter or reference circuit\\.$`),
    (m) => `在 ${m[2]} 个处理器上共有 ${m[1]} 个电路复用${concZh(m[3])}；首次公开流片为 ${m[4]} #${m[5]}。属于常见的公开起始或示例电路。`,
  ],
  [
    new RegExp(`^Shared across ${N} circuits? on ${N} processors?${CONC}; first public tape-out was ${SHORT} #${N}\\.$`),
    (m) => `在 ${m[2]} 个处理器上共有 ${m[1]} 个电路复用${concZh(m[3])}；首次公开流片为 ${m[4]} #${m[5]}。`,
  ],
  [new RegExp(`^Duplicate of circuit #${N}, taped out earlier$`), (m) => `与更早流片的电路 #${m[1]} 相同`],
  [
    new RegExp(`^Origin on this processor is #${N}\\. ${N} other circuits? from ${N} wallets? carry this exact design${CONC}\\.$`),
    (m) => `本处理器上的起点是 #${m[1]}。另有 ${m[2]} 个电路（来自 ${m[3]} 个钱包）带有完全相同的设计${concZh(m[4])}。`,
  ],
  [new RegExp(`^Duplicate of ${SHORT} #${N}, taped out earlier$`), (m) => `与更早流片的 ${m[1]} #${m[2]} 相同`],
  [
    new RegExp(`^First public tape-out was ${SHORT} #${N}\\. ${N} other circuits? from ${N} wallets? carry this exact design${CONC}\\.$`),
    (m) => `首次公开流片是 ${m[1]} #${m[2]}。另有 ${m[3]} 个电路（来自 ${m[4]} 个钱包）带有完全相同的设计${concZh(m[5])}。`,
  ],
  // fair provenance: reference match, shared starter, own re-mint, tiny design, duplicate
  [new RegExp(`^Uses the known reference design for (.+) \\(C = ${N}\\)$`), (m) => `使用 ${m[1]} 的已知参考设计（C = ${m[2]}）`],
  [
    new RegExp(`^Its cost equals (.+)'s reference cost, so it is read as the reference design and not as a copy; first public tape-out was ${ORG}, held across ${N} circuits? by ${N} wallets?${CONC}\\.$`),
    (m) => `它的成本等于 ${m[1]} 的参考成本，因此视为参考设计而不是副本；首次公开流片为 ${orgZh(m[2]!)}，共有 ${m[3]} 个电路、${m[4]} 个钱包持有${concZh(m[5])}。`,
  ],
  [
    new RegExp(`^Held by ${N} wallets? across ${N} processors?, so it is read as a shared starter and not as a copy; first public tape-out was ${ORG}, ${N} circuits? in all${CONC}\\.$`),
    (m) => `由 ${m[1]} 个钱包在 ${m[2]} 个处理器上持有，因此视为共用的起始电路而不是副本；首次公开流片为 ${orgZh(m[3]!)}，共 ${m[4]} 个电路${concZh(m[5])}。`,
  ],
  [new RegExp(`^Re-mint by the wallet that minted ${ORG}$`), (m) => `由铸造了 ${orgZh(m[1]!)} 的同一钱包再次铸造`],
  [
    new RegExp(`^The same wallet minted the first public tape-out of this design, so this is that wallet's own re-mint and not a copy(?:; ${N} other wallets? also holds? it)?(?:; its cost equals (.+)'s reference cost)?\\.$`),
    (m) => `同一钱包铸造了该设计的首次公开流片，因此这是该钱包自己的再次铸造，不是副本${m[1] ? `；另有 ${m[1]} 个钱包也持有` : ''}${m[2] ? `；其成本等于 ${m[2]} 的参考成本` : ''}。`,
  ],
  [new RegExp(`^Too simple to tell a copy from coincidence \\(${N} gates?\\)$`), (m) => `设计过于简单，无法区分副本与巧合（${m[1]} 个门）`],
  [
    new RegExp(`^A design this small is often reached independently, so a match with ${ORG} is not treated as copying; ${N} other circuits? from ${N} wallets? carry it${CONC}\\.$`),
    (m) => `这么小的设计常被独立做出，因此与 ${orgZh(m[1]!)} 相同不按复制处理；另有 ${m[2]} 个电路（来自 ${m[3]} 个钱包）带有它${concZh(m[4])}。`,
  ],
  [
    new RegExp(`^A design this small is often reached independently, so a match with ${SHORT} #${N} is not treated as copying; ${N} wallets? hold it${CONC}\\.$`),
    (m) => `这么小的设计常被独立做出，因此与 ${m[1]} #${m[2]} 相同不按复制处理；共有 ${m[3]} 个钱包持有${concZh(m[4])}。`,
  ],
  [
    new RegExp(`^(?:A different wallet|Another wallet) taped out these exact bytes first \\(${ORG}\\), and ${N} other circuits? from ${N} wallets? carry them${CONC}\\.$`),
    (m) => `另一个钱包最先流片了完全相同的字节（${orgZh(m[1]!)}），另有 ${m[2]} 个电路（来自 ${m[3]} 个钱包）带有这些字节${concZh(m[4])}。`,
  ],
  [
    new RegExp(`^Taped out before ${N} later circuits? from ${N} wallets? on ${N} processors?${CONC}\\. At ${N} gates? it is too simple for a later match to show copying\\.$`),
    (m) => `早于之后来自 ${m[2]} 个钱包在 ${m[3]} 个处理器上的 ${m[1]} 个电路流片${concZh(m[4])}。仅 ${m[5]} 个门，过于简单，后来的相同设计不能说明是复制。`,
  ],
  // same logic, different wiring
  [new RegExp(`^(Same function|Same behaviour) as ${N} other circuits? with different wiring$`), (m) => `与 ${m[2]} 个接线不同的电路${m[1] === 'Same function' ? '功能相同' : '行为相同'}`],
  [new RegExp(`^(Same function|Same behaviour) as ${N} other circuits? from this wallet: its own earlier design, rewired$`), (m) => `与本钱包的 ${m[2]} 个电路${m[1] === 'Same function' ? '功能相同' : '行为相同'}：这是它自己早先设计的重新接线版本`],
  [/^Proved on the full truth table\. The same wallet taped out the other circuit\(s\), so this is its own rewiring and not a copy\.$/, () => '已在完整真值表上证明。其他电路由同一钱包流片，所以这是它自己的重新接线，不是副本。'],
  [/^Matched on 16,384 sampled simulation steps\. The same wallet taped out the other circuit\(s\), so this is its own rewiring and not a copy\.$/, () => '在 16,384 个抽样模拟步骤上结果一致。其他电路由同一钱包流片，所以这是它自己的重新接线，不是副本。'],
  [/^Proved on the full truth table: a rewired copy, or an independent design of the same logic\.$/, () => '已在完整真值表上证明：可能是重新接线的副本，也可能是同一逻辑的独立设计。'],
  [/^Matched on 16,384 sampled simulation steps: strong evidence, not proof\.$/, () => '在 16,384 个抽样模拟步骤上结果一致：证据很强，但不是证明。'],
  // PoD
  [/^Fails FabX's test vectors for (.+)$/, (m) => `没有通过 FabX 对 ${m[1]} 的测试向量`],
  [new RegExp(`^First failing vector: #${N}\\. It earns no task bonus\\.$`), (m) => `第一个失败的向量：#${m[1]}。它拿不到任务奖励。`],
  [new RegExp(`^Not the best design for (.+): rank ${N} of ${N}$`), (m) => `不是 ${m[1]} 的最佳设计：${m[3]} 个中排第 ${m[2]}`],
  [
    new RegExp(`^Its cost C = ${N}; the best known is ${N}\\. Only the lowest-cost design earns the task bonus\\.$`),
    (m) => `它的成本 C = ${m[1]}；已知最低为 ${m[2]}。只有成本最低的设计能拿到任务奖励。`,
  ],
  [/^Leading revealed design for (.+)$/, (m) => `${m[1]} 已公开设计中的领先者`],
  [
    new RegExp(`^Lowest cost among revealed designs \\(C = ${N}\\), first started at block ${N}\\.$`),
    (m) => `已公开设计中成本最低（C = ${m[1]}），最早在区块 ${m[2]} 开始。`,
  ],
  [/^Equal-cost design for (.+) was started first$/, (m) => `${m[1]} 有一个成本相同的设计更早开始`],
  [
    new RegExp(`^Circuit #${N} by ${SHORT} reached C = ${N} at block ${N}\\. On an equal score the earlier one wins\\.$`),
    (m) => `${m[2]} 的电路 #${m[1]} 在区块 ${m[4]} 达到 C = ${m[3]}。成本相同时，更早的获胜。`,
  ],
  [/^Tie-loss risk for (.+): equal-cost design started first$/, (m) => `${m[1]} 同分落后风险：相同成本的设计更早开始`],
  [
    new RegExp(`^Circuit #${N} by ${SHORT} reached C = ${N} at block ${N}\\. Tied designs cannot win the task lead\\.$`),
    (m) => `${m[2]} 的电路 #${m[1]} 在区块 ${m[4]} 达到 C = ${m[3]}。同分设计无法拿到任务领先。`,
  ],
  [/^Runs at (.+)'s reference cost \(C = ([\d,]+)\)$/, (m) => `以 ${m[1]} 的参考成本运行（C = ${m[2]}）`],
  [
    new RegExp(`^Matches (.+)'s published reference baseline \\(Cref = ${N}\\); best revealed cost is C = ${N}\\.$`),
    (m) => `匹配 ${m[1]} 的已公开参考成本（Cref = ${m[2]}）；当前已公开最低成本为 C = ${m[3]}。`,
  ],
  [/^Not eligible for PoD mining$/, () => '不能用于 PoD 挖矿'],
  [/^FabX rejects circuits that contain REF\.$/, () => 'FabX 不接受包含 REF 的电路。'],
  // netlists
  [new RegExp(`^Matches (.+)'s reference design \\(C = ${N}\\)$`), (m) => `匹配 ${m[1]} 的参考设计（C = ${m[2]}）`],
  [
    new RegExp(`^Held across ${N} circuits? by ${N} wallets?${CONC}; first public tape-out was ${SHORT} #${N}\\.$`),
    (m) => `共有 ${m[1]} 个电路、${m[2]} 个钱包持有${concZh(m[3])}；首次公开流片为 ${m[4]} #${m[5]}。`,
  ],
  [new RegExp(`^Matches a common template held by ${N} wallets?$`), (m) => `匹配常见模板，共有 ${m[1]} 个钱包持有`],
  [
    new RegExp(`^Shared across ${N} circuits? on ${N} processors?${CONC}; first public tape-out was ${SHORT} #${N}\\.$`),
    (m) => `在 ${m[2]} 个处理器上共有 ${m[1]} 个电路复用${concZh(m[3])}；首次公开流片为 ${m[4]} #${m[5]}。`,
  ],
  [
    new RegExp(`^Already taped out ${N} times?$`),
    (m) => `已经流片过 ${m[1]} 次`,
  ],
  [
    new RegExp(`^Origin: ${SHORT} #${N}\\. ${N} wallets? holds? this design${CONC}\\. A new tape-out does not inherit the origin's record\\.$`),
    (m) => `首次公开流片：${m[1]} #${m[2]}。${m[3]} 个钱包持有该设计${concZh(m[4])}。重新流片不会继承起点记录。`,
  ],
  [
    new RegExp(`^First indexed copy: ${SHORT} #${N}\\. ${N} wallets? hold it\\. Anyone can copy a public netlist\\.$`),
    (m) => `索引中的第一个：${m[1]} #${m[2]}。${m[3]} 个钱包持有它。公开的网表任何人都能复制。`,
  ],
  [/^No public exact or functional match on X Layer yet$/, () => 'X Layer 上还没有公开的完全相同或功能相同的电路'],
  [
    new RegExp(`^Compared with ${N} taped-out circuits?( \\(exact bytes only; no fingerprint given\\))?\\.$`),
    (m) => `已与 ${m[1]} 个已流片电路比对${m[2] ? '（只比对字节，没有提供行为指纹）' : ''}。`,
  ],
]

/** One finding title or detail in Chinese, or undefined when no pattern matches. */
export function findingZh(en: string): string | undefined {
  const sealed = en === SEALED_EN || en.endsWith(` ${SEALED_EN}`)
  const body = sealed ? en.slice(0, -SEALED_EN.length).trimEnd() : en
  if (!body) return sealed ? SEALED_ZH : undefined
  for (const [re, out] of RULES) {
    const m = re.exec(body)
    if (m) return sealed ? `${out(m)}${SEALED_ZH}` : out(m)
  }
  return undefined
}

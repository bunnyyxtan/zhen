/**
 * Each count's share of the total in tenths of a percent, summing to exactly 1000 (100.0%) when the total is positive.
 * Largest remainder: every share is rounded down, then the tenths left over go to the largest remainders,
 * so six categories never show 99.9% or 100.1% between them.
 */
export function shareTenths(counts: readonly number[]): number[] {
  const total = counts.reduce((a, c) => a + c, 0)
  if (total <= 0) return counts.map(() => 0)
  const exact = counts.map((c) => (c * 1000) / total)
  const out = exact.map(Math.floor)
  const left = 1000 - out.reduce((a, c) => a + c, 0)
  const order = exact.map((e, i) => ({ i, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r || a.i - b.i)
  for (const { i } of order.slice(0, left)) out[i] = (out[i] ?? 0) + 1
  return out
}

/** A share from shareTenths as text, e.g. 412 -> "41.2". */
export const tenthsText = (tenths: number): string => (tenths / 10).toFixed(1)

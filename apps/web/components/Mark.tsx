/** Brand mark: 真 on a vermilion tile, as in the promo. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center font-sc font-bold text-white"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.26,
        fontSize: size * 0.58,
        lineHeight: 1,
        paddingBottom: size * 0.04,
        background: 'linear-gradient(145deg, #FF8A4C 0%, #FF4B2B 55%, #E0331A 100%)',
        boxShadow: `0 ${size * 0.12}px ${size * 0.4}px rgba(255,75,43,0.35), inset 0 1px 0 rgba(255,255,255,0.35)`,
      }}
    >
      真
    </span>
  )
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark />
      <span className="text-[19px] font-semibold tracking-[-0.03em]">zhen</span>
    </span>
  )
}

'use client'

import { motion, useReducedMotion } from 'motion/react'

const EASE = [0.16, 1, 0.3, 1] as const

export function Hero({ processors, circuits }: { processors: string; circuits: string }) {
  const reduce = useReducedMotion()
  const enter = (delay: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 14, filter: 'blur(6px)' }, animate: { opacity: 1, y: 0, filter: 'blur(0px)' }, transition: { duration: 0.7, delay, ease: EASE } }

  return (
    <div className="flex w-full flex-col items-center text-center">
      <motion.p {...enter(0)} className="rounded-full border border-line bg-white/[0.03] px-3.5 py-1.5 font-mono text-[12px] tracking-[0.04em] text-sub">
        For TapeOut buyers on X Layer
      </motion.p>
      <motion.h1
        {...enter(0.08)}
        className="mt-6 max-w-[760px] text-balance text-[44px] font-semibold leading-[1.02] tracking-[-0.045em] text-ink sm:text-[68px]"
      >
        Check a TapeOut design before you pay for it.
      </motion.h1>
      <motion.p {...enter(0.16)} className="mt-6 max-w-[600px] text-pretty text-[17px] leading-relaxed text-sub sm:text-[19px]">
        Zhen reads all {processors} processors and {circuits} circuits on X Layer, and tells you if what you&rsquo;re buying is a copy, a look-alike or a
        losing design.
      </motion.p>
    </div>
  )
}

'use client'

import { useEffect } from 'react'

const SCRIPTS = ['/assets/system.js', '/assets/motion/motion.js', '/assets/layout/layout.js']

/** Loads the design kit's scripts after React hydrates, so their DOM changes never race hydration. */
export function KitScripts() {
  useEffect(() => {
    for (const src of SCRIPTS) {
      if (document.querySelector(`script[src="${src}"]`)) continue
      const el = document.createElement('script')
      el.type = 'module'
      el.src = src
      document.body.appendChild(el)
    }
  }, [])
  return null
}

'use client'

import { usePathname } from 'next/navigation'

function isZhPath(pathname: string | null): boolean {
  return pathname === '/zh' || Boolean(pathname?.startsWith('/zh/'))
}

/** Verdict-layout skeleton (title bar, reading header with gauge & verdict line, finding rows, and side panel). */
export function VerdictSkeleton() {
  const zh = isZhPath(usePathname())
  return (
    <section className="vx ld-vx" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{zh ? '正在加载检查结果…' : 'Loading verdict…'}</span>
      <div className="ld-crumbs" aria-hidden="true">
        <span className="ld-shimmer ld-w-48" />
        <span className="ld-shimmer ld-w-96" />
      </div>
      <header className="vx__head" aria-hidden="true">
        <div className="vx__title">
          <div className="ld-shimmer ld-h-title" />
          <div className="ld-shimmer ld-h-sub" />
        </div>
        <div className="vx__actions">
          <div className="ld-shimmer ld-btn" />
          <div className="ld-shimmer ld-btn" />
        </div>
      </header>
      <div className="vx-sheet" aria-hidden="true">
        <div className="vx-reading">
          <div className="vx-reading__head">
            <span className="vx-gauge" data-step={0}>
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
            <div className="vx-reading__said">
              <div className="ld-shimmer ld-eyebrow" />
              <div className="ld-shimmer ld-verdict-line" />
              <div className="ld-shimmer ld-tally" />
            </div>
          </div>
          <div className="vx-findings">
            {[0, 1, 2].map((i) => (
              <div key={i} className="vx-finding">
                <div className="ld-shimmer ld-sev" />
                <div className="vx-finding__body">
                  <div className="ld-shimmer ld-area" />
                  <div className="ld-shimmer ld-ftitle" />
                  <div className="ld-shimmer ld-fdetail" />
                  <div className="ld-shimmer ld-fdetail ld-fdetail--short" />
                </div>
              </div>
            ))}
          </div>
          <div className="vx-reading__foot">
            <div className="ld-shimmer ld-foot-l" />
            <div className="ld-shimmer ld-foot-r" />
          </div>
        </div>
        <aside className="vx-sheet__side">
          <div className="vx-panel">
            <div className="ld-shimmer ld-panel-h" />
            <div className="vx-facts">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i}>
                  <span className="ld-shimmer ld-fact-k" />
                  <span className="ld-shimmer ld-fact-v" />
                </div>
              ))}
            </div>
          </div>
          <div className="vx-panel">
            <div className="ld-shimmer ld-panel-h" />
            <div className="ld-shimmer ld-fdetail" />
            <div className="ld-shimmer ld-btn" />
          </div>
        </aside>
      </div>
    </section>
  )
}

/** Quiet skeleton placeholder for streamed RPC sidebar panels (Seller badge, Verify this yourself). */
export function SidePanelSkeleton() {
  return (
    <div className="vx-panel" aria-hidden="true">
      <div className="ld-shimmer ld-panel-h" />
      <div className="ld-shimmer ld-fdetail" />
      <div className="ld-shimmer ld-btn" />
    </div>
  )
}

/** Skeleton rows matching A1 style for /watch while live watchlist state loads. */
export function WatchRowsSkeleton({ rows = 2 }: { rows?: number }) {
  const zh = isZhPath(usePathname())
  return (
    <div className="ld-watch" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{zh ? '正在加载关注状态…' : 'Loading watchlist status…'}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ld-watch__row" aria-hidden="true">
          <div className="ld-watch__col">
            <div className="ld-shimmer ld-ftitle" />
            <div className="ld-shimmer ld-area" />
          </div>
          <div className="ld-shimmer ld-sev" />
          <div className="ld-shimmer ld-fdetail" />
          <div className="ld-shimmer ld-fact-k" />
        </div>
      ))}
    </div>
  )
}

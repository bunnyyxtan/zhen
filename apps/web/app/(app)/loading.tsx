/** Shown the moment a sidebar link is clicked, while the server reads the snapshot for the next page. */
export default function Loading() {
  return (
    <div className="ld" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="ld__title" />
      <div className="ld__line" />
      <div className="ld__panel" />
      <div className="ld__panel ld__panel--short" />
    </div>
  )
}

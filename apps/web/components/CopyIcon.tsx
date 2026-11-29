/** A small copy button for a full hash or address. Rendered with the page (no script adds it), so hydration matches;
 *  /assets/ux.js handles the click, copies data-copy and shows "Copied". */
export function CopyIcon({ value, label = 'Copy full value' }: { value: string; label?: string }) {
  return (
    <button type="button" className="copy-ic" data-copy={value} aria-label={label} title="Copy">
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
        <path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
      </svg>
    </button>
  )
}

import { localize } from './lang'
import type { Lang } from './lang'

const ROOT = 'usezhen.xyz'
/** Section roots: the subdomain's front page already shows them. */
const SECTION_HOSTS: Readonly<Record<string, string>> = { docs: 'docs', status: 'status', app: 'app' }
/** Product pages that live on the app subdomain. */
const APP_PATHS: ReadonlySet<string> = new Set(['check', 'usage', 'c', 'n', 'a', 'pod', 'processors', 'badges', 'watch'])

/**
 * A link from the landing page or marketing chrome into the docs, status or app subdomain, in the page's language.
 * Other paths (security, terms, ...) stay on the main domain.
 */
export function siteLink(lang: Lang, href: string): string {
  const first = href.split(/[/?#]/)[1] ?? ''
  const sub = SECTION_HOSTS[first] ?? (APP_PATHS.has(first) ? 'app' : undefined)
  if (!sub) return localize(lang, href)
  const rest = href === `/${first}` && SECTION_HOSTS[first] ? '/' : href
  return `https://${sub}.${ROOT}${localize(lang, rest)}`
}

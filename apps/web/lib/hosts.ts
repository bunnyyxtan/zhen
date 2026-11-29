import { localize } from './lang'
import type { Lang } from './lang'

const ROOT = 'usezhen.xyz'

/** Zhen's official account on X. */
export const X_HANDLE = '@usezhen'
export const X_URL = 'https://x.com/usezhen'

/** The source repository is private for now: pages show its links only when ZHEN_REPO_PUBLIC=true. */
export const repoPublic = (): boolean => process.env.ZHEN_REPO_PUBLIC === 'true'
/** Section roots: the subdomain's front page already shows them. */
const SECTION_HOSTS: Readonly<Record<string, string>> = { docs: 'docs', status: 'status', app: 'app' }
/** Product pages that live on the app subdomain. */
const APP_PATHS: ReadonlySet<string> = new Set(['check', 'usage', 'c', 'n', 'a', 'pod', 'processors', 'badges', 'watch'])

/**
 * A link from the landing page or marketing chrome into the docs, status or app subdomain, in the page's language.
 * Other paths (security, terms, ...) stay on the main domain.
 */
export const ROOT_HOST = ROOT

/** A main-domain page (landing, security, terms...) as an absolute link, for pages served on a subdomain. */
export const mainLink = (lang: Lang, href: string): string => `https://${ROOT}${localize(lang, href)}`

/** The subdomain a site path (no /zh prefix) lives on, or undefined for the main domain. */
export function sectionOf(href: string): string | undefined {
  const first = href.split(/[/?#]/)[1] ?? ''
  return SECTION_HOSTS[first] ?? (APP_PATHS.has(first) ? 'app' : undefined)
}

export function siteLink(lang: Lang, href: string): string {
  const first = href.split(/[/?#]/)[1] ?? ''
  const sub = sectionOf(href)
  if (!sub) return localize(lang, href)
  const rest = href === `/${first}` && SECTION_HOSTS[first] ? '/' : href
  return `https://${sub}.${ROOT}${localize(lang, rest)}`
}

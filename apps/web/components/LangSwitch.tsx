import { localize } from '@/lib/lang'
import type { Lang } from '@/lib/lang'

/** A link to this same page in the other language. `here` is the path and query without the /zh prefix. */
export function LangSwitch({ lang, here, className }: { lang: Lang; here: string; className?: string }) {
  const other: Lang = lang === 'zh' ? 'en' : 'zh'
  return (
    <a className={className} href={localize(other, here)} hrefLang={other === 'zh' ? 'zh-CN' : 'en'} lang={other === 'zh' ? 'zh-CN' : 'en'}>
      {other === 'zh' ? '中文' : 'English'}
    </a>
  )
}

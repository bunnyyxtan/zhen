import type { Metadata } from 'next'
import { WatchClient } from '@/components/WatchClient'
import { i18n } from '@/lib/i18n'
import { pageMeta } from '@/lib/share'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await i18n()
  return pageMeta(
    t('Watchlist & Alerts', '关注列表与提醒'),
    t(
      'Track TapeOut circuits, PoD tasks, and same-name processors from other deployers with live 60-second X Layer RPC delta checks and RSS feeds.',
      '追踪 TapeOut 电路、PoD 任务与冒名处理器，支持 60 秒链上增量与 RSS 订阅提醒。',
    ),
    '/watch',
    lang,
  )
}

export default async function WatchPage() {
  const { lang, t } = await i18n()
  return (
    <>
      <header className="pg-head">
        <h1>{t('Watchlist & Alerts', '关注列表与提醒')}</h1>
        <p>
          {t(
            'Get notified when a watched origin design is duplicated, a PoD task lead changes, or a look-alike processor deploys on X Layer.',
            '当关注的起源设计出现新重复、PoD 任务领先者变更或 X Layer 出现同名冒名处理器时及时提醒。',
          )}
        </p>
      </header>
      <WatchClient lang={lang} />
    </>
  )
}

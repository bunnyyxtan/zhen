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
      'Track TapeOut circuits, PoD tasks, and same-name processors from other deployers with live X Layer RPC checks, RSS feeds, and alerts checked about every 5 minutes.',
      '追踪 TapeOut 电路、PoD 任务与同名不同部署者处理器，支持实时 X Layer RPC 检查、RSS 订阅与约每 5 分钟检查一次的提醒。',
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

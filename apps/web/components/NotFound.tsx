import Link from 'next/link'
import { i18n } from '@/lib/i18n'

/** What a wrong address shows instead of Next's bare 404: what happened, and the two ways back. */
export async function NotFound() {
  const { t, l } = await i18n()
  return (
    <div className="nf">
      <header className="pg-head">
        <h1>{t('Nothing at this address', '这个地址没有内容')}</h1>
        <p>
          {t(
            'The link may be mistyped, or point to something TapeOut does not have. Paste a circuit or processor address into Check to find it.',
            '链接可能有误，或者指向 TapeOut 上不存在的内容。把电路或处理器地址粘贴到“检查”里就能找到。',
          )}
        </p>
      </header>
      <div className="nf__actions">
        <Link className="btn btn--primary" href={l('/check')}>
          {t('Check a circuit', '检查电路')}
        </Link>
        <Link className="btn btn--secondary" href={l('/app')}>
          {t('Overview', '概览')}
        </Link>
      </div>
    </div>
  )
}

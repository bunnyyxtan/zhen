import type { Metadata, Viewport } from 'next'
import { i18n } from '@/lib/i18n'
import { htmlLang } from '@/lib/lang'
import { SHARE } from '@/lib/share'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await i18n()
  const title = t('Zhen: copy checks for TapeOut circuits on X Layer', 'Zhen：X Layer 上 TapeOut 电路的副本检查')
  return {
    // Absolute share-image URLs need the site origin: ZHEN_SITE_URL, else Vercel's production domain, else local dev.
    metadataBase: new URL(
      process.env.ZHEN_SITE_URL ??
        (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3300'),
    ),
    title,
    description: t(
      'Before you buy a TapeOut circuit or processor, Zhen tells you if it is a copy, a look-alike or a losing mining design, from the whole X Layer index.',
      '买 TapeOut 电路或处理器之前，Zhen 根据整个 X Layer 索引告诉你：它是不是副本、是不是同名处理器、挖矿设计会不会输。',
    ),
    openGraph: {
      ...SHARE,
      title,
      description: t(
        'Copies, look-alike processors and losing PoD designs, read from all of TapeOut on X Layer.',
        '副本、同名处理器和不占优的 PoD 设计，读取自 X Layer 上全部 TapeOut 数据。',
      ),
    },
    twitter: { card: 'summary_large_image' },
    icons: { icon: '/favicon.svg' },
    other: { 'site-kind': 'software', 'page-type': 'software' },
  }
}

export const viewport: Viewport = { themeColor: '#f4f4f5', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

// Kit stylesheets in the order the design kit requires; page.css last, after the palette.
const CSS = [
  '/assets/system.css',
  '/assets/ui/cards.css',
  '/assets/motion/motion.css',
  '/assets/backgrounds/backgrounds.css',
  '/assets/layout/layout.css',
  '/assets/icons/icon.css',
  '/assets/ui/base.css',
  '/assets/ui/window/fragment.css',
  '/assets/moments/liquid-type/moment.css',
  '/assets/page.css',
  '/assets/app.css',
]

const BOOT =
  "document.documentElement.classList.add('m-enter');setTimeout(function(){document.documentElement.classList.add('m-enter-done')},700);" +
  "document.documentElement.classList.add('mo-js');setTimeout(function(){document.documentElement.classList.add('mo-safe')},2500);"

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang } = await i18n()
  return (
    <html lang={htmlLang(lang)} data-type="software" data-radius="soft" data-buttons="solid" data-motion="" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Funnel+Display:wght@400..700&family=Funnel+Sans:wght@400..600&family=DM+Mono:wght@400;500&display=swap"
        />
        {CSS.map((href) => (
          <link key={href} rel="stylesheet" href={href} precedence="default" />
        ))}
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <script src="/assets/backgrounds/backgrounds.js" async={false} />
      </head>
      <body suppressHydrationWarning>
        {children}
      </body>
    </html>
  )
}

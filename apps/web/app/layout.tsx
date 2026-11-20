import type { Metadata, Viewport } from 'next'

export const metadata: Metadata = {
  // Absolute share-image URLs need the site origin: ZHEN_SITE_URL, else Vercel's production domain, else local dev.
  metadataBase: new URL(
    process.env.ZHEN_SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3300'),
  ),
  title: 'Zhen: copy checks for TapeOut circuits on X Layer',
  description:
    'Before you buy a TapeOut circuit or processor, Zhen tells you if it is a copy, a look-alike or a losing mining design, from the whole X Layer index.',
  openGraph: {
    title: 'Zhen: copy checks for TapeOut circuits on X Layer',
    description: 'Copies, look-alike processors and losing PoD designs, read from all of TapeOut on X Layer.',
    type: 'website',
    images: [{ url: '/share.jpg', width: 1440, height: 900, alt: 'The Zhen checker showing a copied TapeOut circuit' }],
  },
  twitter: { card: 'summary_large_image' },
  icons: { icon: '/favicon.svg' },
  other: { 'site-kind': 'software', 'page-type': 'software' },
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-type="software" data-radius="soft" data-buttons="solid" data-motion="" suppressHydrationWarning>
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

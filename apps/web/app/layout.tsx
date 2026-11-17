import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono, Noto_Sans_SC } from 'next/font/google'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', weight: ['400', '500', '600'] })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', weight: ['400', '500'] })
// Only the 真 glyph is used; unicode-range splitting downloads just its slice.
const notoSC = Noto_Sans_SC({ subsets: ['latin'], variable: '--font-noto-sc', weight: '700', preload: false })

export const metadata: Metadata = {
  title: 'Zhen: check a TapeOut design before you pay',
  description:
    'Zhen reads every processor and circuit on X Layer and tells you if a TapeOut circuit, processor or netlist is a copy, a look-alike or a losing design.',
  openGraph: {
    title: 'Zhen: check a TapeOut design before you pay',
    description: 'Copies, look-alike processors and losing PoD designs, checked against the whole of TapeOut on X Layer.',
    type: 'website',
  },
}

export const viewport: Viewport = { themeColor: '#08070A' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${notoSC.variable}`}>
      <body>
        <div className="field" aria-hidden />
        {children}
      </body>
    </html>
  )
}

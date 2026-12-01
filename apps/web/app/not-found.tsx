import { headers } from 'next/headers'
import { AppShell } from '@/components/AppShell'
import { NotFound } from '@/components/NotFound'
import { Footer, Nav } from '@/components/SiteChrome'

/**
 * Any unknown path. On the app address it sits inside the app frame (sidebar and search stay); on the main, docs and
 * status addresses it sits inside the marketing header and footer, because there is no app there.
 */
export default async function RootNotFound() {
  const host = ((await headers()).get('x-zhen-host') ?? '').toLowerCase()
  const marketing = host === 'usezhen.xyz' || host === 'www.usezhen.xyz' || host === 'docs.usezhen.xyz' || host === 'status.usezhen.xyz'
  if (marketing) {
    return (
      <>
        <Nav />
        <main id="top" className="vp">
          <div className="wrap">
            <NotFound />
          </div>
        </main>
        <Footer />
      </>
    )
  }
  return (
    <AppShell>
      <NotFound />
    </AppShell>
  )
}

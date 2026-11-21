import { AppShell } from '@/components/AppShell'
import { NotFound } from '@/components/NotFound'

/** Any unknown path: shown inside the app frame, so the sidebar and search are still there. */
export default function RootNotFound() {
  return (
    <AppShell>
      <NotFound />
    </AppShell>
  )
}

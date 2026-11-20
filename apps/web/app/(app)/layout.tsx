import { AppShell } from '@/components/AppShell'

/** Every app page (overview, check, processors and verdict pages) sits in the sidebar frame. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>
}

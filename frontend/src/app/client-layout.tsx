"use client"

import { Providers } from "@/components/providers"
import { AppShell } from "@/components/app-shell"
import { DevToolbar } from "@/components/dev/dev-toolbar"

export function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <AppShell>{children}</AppShell>
      <DevToolbar />
    </Providers>
  )
}

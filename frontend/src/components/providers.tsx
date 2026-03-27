"use client"

import { type ReactNode } from "react"
import { MsalProvider } from "@azure/msal-react"
import { msalInstance } from "@/lib/msal"
import { DevAuthProvider } from "@/hooks/useDevAuth"
import { Toaster } from "@/components/ui/sonner"

const isDevMode = process.env.NEXT_PUBLIC_DEV_AUTH === "true"

export function Providers({ children }: { children: ReactNode }) {
  if (isDevMode) {
    return (
      <DevAuthProvider>
        {children}
        <Toaster />
      </DevAuthProvider>
    )
  }

  return (
    <MsalProvider instance={msalInstance}>
      <DevAuthProvider>
        {children}
        <Toaster />
      </DevAuthProvider>
    </MsalProvider>
  )
}

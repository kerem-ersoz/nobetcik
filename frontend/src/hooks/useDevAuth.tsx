"use client"

import { createContext, useContext, useState, useCallback, type ReactNode } from "react"
import type { UserRole } from "@/types/api"
import { setDevAuth, getDevAuth } from "@/lib/api"

export interface DevUser {
  sub: string
  org_id: string
  role: UserRole
  email: string
  name: string
}

// sub values must match seeded Doctor.user_id, org_id must match seeded org UUIDs
// IMPORTANT: email must be ASCII-only — it's sent in HTTP headers (X-Dev-Auth JSON)
const DEFAULT_DEV_USERS: DevUser[] = [
  { sub: "dev-0a01-0", org_id: "00000000-0000-0000-0000-000000000a01", role: "admin", email: "admin-a@test.example.com", name: "Dr. Ayşe Yılmaz (Admin, Org A)" },
  { sub: "dev-0a01-1", org_id: "00000000-0000-0000-0000-000000000a01", role: "scheduler", email: "sched-a@test.example.com", name: "Dr. Mehmet Kaya (Scheduler, Org A)" },
  { sub: "dev-0a01-2", org_id: "00000000-0000-0000-0000-000000000a01", role: "doctor", email: "doc-a@test.example.com", name: "Dr. Zeynep Demir (Doctor, Org A)" },
  { sub: "dev-0b01-0", org_id: "00000000-0000-0000-0000-000000000b01", role: "admin", email: "admin-b@test.example.com", name: "Dr. Canan Güneş (Admin, Org B)" },
  { sub: "dev-0b01-2", org_id: "00000000-0000-0000-0000-000000000b01", role: "doctor", email: "doc-b@test.example.com", name: "Dr. Pınar Korkmaz (Doctor, Org B)" },
]

interface DevAuthContextValue {
  currentUser: DevUser | null
  setCurrentUser: (user: DevUser) => void
  devUsers: DevUser[]
  isDevMode: boolean
}

const DevAuthContext = createContext<DevAuthContextValue>({
  currentUser: null,
  setCurrentUser: () => {},
  devUsers: DEFAULT_DEV_USERS,
  isDevMode: false,
})

export function DevAuthProvider({ children }: { children: ReactNode }) {
  const isDevMode = process.env.NEXT_PUBLIC_DEV_AUTH === "true"
  const [currentUser, setCurrentUserState] = useState<DevUser | null>(() => {
    if (!isDevMode) return null
    const existing = getDevAuth()
    if (existing) {
      const match = DEFAULT_DEV_USERS.find((u) => u.sub === existing.sub)
      return match ?? null
    }
    // Auto-select first user in dev mode
    const first = DEFAULT_DEV_USERS[0]
    setDevAuth({ sub: first.sub, org_id: first.org_id, role: first.role, email: first.email })
    return first
  })

  const setCurrentUser = useCallback((user: DevUser) => {
    setCurrentUserState(user)
    setDevAuth({ sub: user.sub, org_id: user.org_id, role: user.role, email: user.email })
  }, [])

  return (
    <DevAuthContext.Provider value={{ currentUser, setCurrentUser, devUsers: DEFAULT_DEV_USERS, isDevMode }}>
      {children}
    </DevAuthContext.Provider>
  )
}

export function useDevAuth() {
  return useContext(DevAuthContext)
}

"use client"

import { useMsal } from "@azure/msal-react"
import { loginRequest } from "@/lib/msal"
import { useDevAuth } from "@/hooks/useDevAuth"
import type { UserRole } from "@/types/api"

interface AuthState {
  isAuthenticated: boolean
  isLoading: boolean
  user: { sub: string; email: string; name: string } | null
  role: UserRole | undefined
  orgId: string | undefined
  login: () => void
  logout: () => void
  getToken: () => Promise<string>
}

export function useAuth(): AuthState {
  const { currentUser, isDevMode } = useDevAuth()

  // Dev mode: use dev auth context
  if (isDevMode) {
    return {
      isAuthenticated: !!currentUser,
      isLoading: false,
      user: currentUser ? { sub: currentUser.sub, email: currentUser.email, name: currentUser.name } : null,
      role: currentUser?.role,
      orgId: currentUser?.org_id,
      login: () => {},
      logout: () => {},
      getToken: async () => "",
    }
  }

  // Production: use MSAL
  return useMsalAuth()
}

function useMsalAuth(): AuthState {
  const { instance, accounts, inProgress } = useMsal()
  const account = accounts[0]

  const login = () => instance.loginRedirect(loginRequest)
  const logout = () => instance.logoutRedirect()

  const getToken = async (): Promise<string> => {
    if (!account) throw new Error("Not authenticated")
    const response = await instance.acquireTokenSilent({
      ...loginRequest,
      account,
    })
    return response.accessToken
  }

  return {
    isAuthenticated: !!account,
    isLoading: inProgress !== "none",
    user: account
      ? {
          sub: account.localAccountId,
          email: (account.idTokenClaims?.email as string) ?? "",
          name: account.name ?? "",
        }
      : null,
    role: account?.idTokenClaims?.extension_role as UserRole | undefined,
    orgId: account?.idTokenClaims?.extension_org_id as string | undefined,
    login,
    logout,
    getToken,
  }
}

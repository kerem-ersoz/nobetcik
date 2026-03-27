# MSAL.js Configuration

Frontend authentication using `@azure/msal-browser` for Azure AD B2C.

## Installation

```bash
npm install @azure/msal-browser @azure/msal-react
```

## Configuration (`frontend/src/lib/msal.ts`)

```typescript
import { PublicClientApplication, Configuration, LogLevel } from "@azure/msal-browser"

const msalConfig: Configuration = {
  auth: {
    clientId: process.env.NEXT_PUBLIC_B2C_CLIENT_ID!,
    authority: `https://nobetcikauth.b2clogin.com/nobetcikauth.onmicrosoft.com/B2C_1_signin`,
    knownAuthorities: ["nobetcikauth.b2clogin.com"],
    redirectUri: process.env.NEXT_PUBLIC_REDIRECT_URI || "http://localhost:3000/auth/callback",
    postLogoutRedirectUri: "/",
  },
  cache: {
    cacheLocation: "memoryStorage", // Never localStorage — security best practice
  },
}

export const msalInstance = new PublicClientApplication(msalConfig)

export const loginRequest = {
  scopes: ["https://nobetcikauth.onmicrosoft.com/nobetcik-api/default"],
}
```

## Auth Hook (`frontend/src/hooks/useAuth.ts`)

```typescript
import { useMsal } from "@azure/msal-react"
import { loginRequest } from "@/lib/msal"

export function useAuth() {
  const { instance, accounts } = useMsal()
  const account = accounts[0]

  const login = () => instance.loginRedirect(loginRequest)
  const logout = () => instance.logoutRedirect()

  const getToken = async (): Promise<string> => {
    const response = await instance.acquireTokenSilent({
      ...loginRequest,
      account,
    })
    return response.accessToken
  }

  return {
    isAuthenticated: !!account,
    user: account,
    role: account?.idTokenClaims?.extension_role as string | undefined,
    orgId: account?.idTokenClaims?.extension_org_id as string | undefined,
    email: account?.idTokenClaims?.email as string | undefined,
    login,
    logout,
    getToken,
  }
}
```

## Dev Mode Bypass

When `NEXT_PUBLIC_DEV_AUTH=true`, MSAL is not initialized. Instead, the API client sends `X-Dev-Auth` headers. The `useAuth` hook returns mock values from the dev toolbar state.

```typescript
// In useAuth.ts
if (process.env.NEXT_PUBLIC_DEV_AUTH === "true") {
  // Return dev auth state from DevToolbar context
  return useDevAuth()
}
```

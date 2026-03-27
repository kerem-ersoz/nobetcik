import { PublicClientApplication, Configuration } from "@azure/msal-browser"

const msalConfig: Configuration = {
  auth: {
    clientId: process.env.NEXT_PUBLIC_B2C_CLIENT_ID || "",
    authority: `https://nobetcikauth.b2clogin.com/nobetcikauth.onmicrosoft.com/B2C_1_signin`,
    knownAuthorities: ["nobetcikauth.b2clogin.com"],
    redirectUri: process.env.NEXT_PUBLIC_REDIRECT_URI || "http://localhost:3000/auth/callback",
    postLogoutRedirectUri: "/",
  },
  cache: {
    cacheLocation: "memoryStorage",
  },
}

export const msalInstance = new PublicClientApplication(msalConfig)

export const loginRequest = {
  scopes: ["https://nobetcikauth.onmicrosoft.com/nobetcik-api/default"],
}

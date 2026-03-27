# Azure AD B2C Setup

## B2C Tenant

- Tenant name: `nobetcikauth.onmicrosoft.com`
- Separate from the primary Azure AD tenant (this is how B2C works)
- Linked to the Azure subscription as a resource

## Custom User Attributes

Register these in the B2C tenant under "User attributes":

| Attribute | Type | Purpose | Set By |
|---|---|---|---|
| `extension_org_id` | String | Tenant ID (UUID) | Graph API during invitation |
| `extension_role` | String | Role: admin / scheduler / doctor | Graph API during invitation |

These appear in JWTs as `extension_<app-client-id>_org_id` and `extension_<app-client-id>_role`. Configure the user flows to include them in token claims.

## App Registrations

### nobetcik-spa (frontend)

- Type: Single-page application (public client)
- Redirect URIs:
  - `https://nobetcik.com/auth/callback` (prod)
  - `http://localhost:3000/auth/callback` (dev)
- Implicit grant: disabled (use auth code flow with PKCE)
- API permissions: `nobetcik-api://default`

### nobetcik-api (backend)

- Type: Web API (confidential client)
- Expose API: scope `nobetcik-api://default`
- App ID URI: `https://nobetcikauth.onmicrosoft.com/nobetcik-api`

## User Flows

| Flow | Name | Purpose |
|---|---|---|
| Sign Up | `B2C_1_signup` | New user registration (from invitation link) |
| Sign In | `B2C_1_signin` | Email + password login |
| Password Reset | `B2C_1_reset` | Self-service password reset |

Configure all flows to return claims: `sub`, `email`, `extension_org_id`, `extension_role`.

## Graph API Service Principal

For the invitation flow, the backend needs a Graph API client to pre-create users:

- Register an app in the B2C tenant with `User.ReadWrite.All` permission
- Create a client secret → store in Azure Key Vault (`kv-nobetcik`)
- Backend uses `msal` Python library for client credential flow to get Graph API token

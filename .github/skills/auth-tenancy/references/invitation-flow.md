# Invitation Flow

Admin invites a doctor → B2C pre-creates the user → doctor sets password on first login.

## Sequence

```
1. Admin → POST /api/v1/invitations {email, role}
2. Backend:
   a. Creates `invitations` record (status: pending)
   b. Calls B2C Graph API to create user with extension_org_id + extension_role
   c. Sends invitation email with link to B2C signup flow
3. Doctor clicks link → B2C signup page (just sets password, org/role pre-assigned)
4. Doctor logs in → B2C issues JWT with extension_org_id + extension_role
5. Backend receives first request → JIT creates `doctors` record if not exists
```

## Backend: Graph API User Creation

```python
import httpx
from msal import ConfidentialClientApplication

# MSAL client for Graph API (client credentials flow)
graph_app = ConfidentialClientApplication(
    client_id=os.environ["B2C_GRAPH_CLIENT_ID"],
    client_credential=os.environ["B2C_GRAPH_CLIENT_SECRET"],
    authority=f"https://login.microsoftonline.com/{os.environ['B2C_TENANT_ID']}",
)


async def create_b2c_user(email: str, org_id: str, role: str) -> str:
    """Pre-create a user in B2C with org and role attributes."""
    token = graph_app.acquire_token_for_client(
        scopes=["https://graph.microsoft.com/.default"]
    )

    # The extension attribute names include the B2C extensions app client ID
    ext_app_id = os.environ["B2C_EXTENSIONS_APP_ID"].replace("-", "")

    user_data = {
        "accountEnabled": True,
        "displayName": email.split("@")[0],
        "identities": [
            {
                "signInType": "emailAddress",
                "issuer": f"{os.environ['B2C_TENANT_NAME']}.onmicrosoft.com",
                "issuerAssignedId": email,
            }
        ],
        "passwordProfile": {
            "forceChangePasswordNextSignIn": True,
            "password": _generate_temp_password(),  # Temporary, doctor changes on first login
        },
        f"extension_{ext_app_id}_org_id": org_id,
        f"extension_{ext_app_id}_role": role,
    }

    async with httpx.AsyncClient() as client:
        resp = await client.post(
            "https://graph.microsoft.com/v1.0/users",
            json=user_data,
            headers={"Authorization": f"Bearer {token['access_token']}"},
        )
        resp.raise_for_status()
        return resp.json()["id"]
```

## JIT Provisioning (on first login)

```python
async def ensure_doctor_exists(session: AsyncSession, user: UserClaims) -> Doctor:
    """Create doctor record on first login if it doesn't exist."""
    result = await session.execute(
        select(Doctor).where(Doctor.user_id == user.sub)
    )
    doctor = result.scalar_one_or_none()
    if doctor is None:
        doctor = Doctor(
            user_id=user.sub,
            org_id=user.org_id,
            name=user.email.split("@")[0],  # Placeholder, admin can update
            email=user.email,
        )
        session.add(doctor)
        await session.commit()
    return doctor
```

## Invitation Table

```sql
CREATE TABLE invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id),
    email VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('admin', 'scheduler', 'doctor')),
    status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired')),
    invited_by UUID NOT NULL REFERENCES users(id),
    b2c_user_id VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted_at TIMESTAMPTZ
);
```

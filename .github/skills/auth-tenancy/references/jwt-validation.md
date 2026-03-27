# JWT Validation Dependency

FastAPI dependency that validates Azure AD B2C JWTs or accepts dev auth bypass.

## Implementation (`backend/app/deps/auth.py`)

```python
import json
import os
from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request
from jwt import PyJWKClient


@dataclass
class UserClaims:
    sub: str
    org_id: str
    role: str  # "admin" | "scheduler" | "doctor"
    email: str


# B2C JWKS client (cached, fetches public keys for JWT verification)
_jwks_client: PyJWKClient | None = None


def _get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        b2c_tenant = os.environ["B2C_TENANT_NAME"]
        policy = os.environ.get("B2C_SIGNIN_POLICY", "B2C_1_signin")
        jwks_url = (
            f"https://{b2c_tenant}.b2clogin.com/{b2c_tenant}.onmicrosoft.com"
            f"/{policy}/discovery/v2.0/keys"
        )
        _jwks_client = PyJWKClient(jwks_url)
    return _jwks_client


def _parse_dev_auth(request: Request) -> UserClaims:
    """Parse X-Dev-Auth header in development mode."""
    header = request.headers.get("X-Dev-Auth")
    if not header:
        raise HTTPException(status_code=401, detail="Missing auth")
    try:
        data = json.loads(header)
        return UserClaims(
            sub=data["sub"],
            org_id=data["org_id"],
            role=data["role"],
            email=data.get("email", "dev@test.com"),
        )
    except (json.JSONDecodeError, KeyError) as e:
        raise HTTPException(status_code=401, detail="Invalid dev auth header")


def _validate_b2c_token(request: Request) -> UserClaims:
    """Validate a real B2C JWT."""
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")

    token = auth_header[7:]
    try:
        signing_key = _get_jwks_client().get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=os.environ["B2C_API_CLIENT_ID"],
        )
        return UserClaims(
            sub=payload["sub"],
            org_id=payload.get("extension_org_id", ""),
            role=payload.get("extension_role", "doctor"),
            email=payload.get("email", ""),
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


async def get_current_user(request: Request) -> UserClaims:
    """Main auth dependency. Uses dev bypass or real B2C validation."""
    app_env = os.environ.get("APP_ENV", "production")

    if app_env == "development":
        if request.headers.get("X-Dev-Auth"):
            return _parse_dev_auth(request)
        # In dev mode, also accept Bearer tokens (for testing real B2C flow)
        if request.headers.get("Authorization"):
            return _validate_b2c_token(request)
        raise HTTPException(status_code=401, detail="Missing auth")

    # Production: ONLY accept real B2C tokens
    if request.headers.get("X-Dev-Auth"):
        raise HTTPException(status_code=403, detail="Dev auth not allowed")
    return _validate_b2c_token(request)


# Type alias for use in endpoint signatures
CurrentUser = Annotated[UserClaims, Depends(get_current_user)]
```

## Usage in Endpoints

```python
from app.deps.auth import CurrentUser

@router.get("/api/v1/doctors/me")
async def get_my_profile(user: CurrentUser):
    # user.sub, user.org_id, user.role, user.email are available
    ...
```

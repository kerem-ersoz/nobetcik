from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request
from jwt import PyJWKClient

from app.config import settings

_jwks_client: PyJWKClient | None = None


@dataclass
class UserClaims:
    sub: str
    org_id: str
    role: str  # "admin" | "scheduler" | "doctor"
    email: str


def _get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        jwks_url = (
            f"https://{settings.b2c_tenant_name}.b2clogin.com"
            f"/{settings.b2c_tenant_name}.onmicrosoft.com"
            f"/{settings.b2c_signin_policy}/discovery/v2.0/keys"
        )
        _jwks_client = PyJWKClient(jwks_url)
    return _jwks_client


def _parse_dev_auth(request: Request) -> UserClaims:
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
    except (json.JSONDecodeError, KeyError):
        raise HTTPException(status_code=401, detail="Invalid dev auth header")


def _validate_b2c_token(request: Request) -> UserClaims:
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
            audience=settings.b2c_api_client_id,
        )

        ext_app_id = settings.b2c_extensions_app_id.replace("-", "")
        return UserClaims(
            sub=payload["sub"],
            org_id=payload.get(f"extension_{ext_app_id}_org_id", ""),
            role=payload.get(f"extension_{ext_app_id}_role", "doctor"),
            email=payload.get("email", ""),
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


async def get_current_user(request: Request) -> UserClaims:
    if settings.app_env == "development":
        if request.headers.get("X-Dev-Auth"):
            return _parse_dev_auth(request)
        if request.headers.get("Authorization"):
            return _validate_b2c_token(request)
        raise HTTPException(status_code=401, detail="Missing auth")

    # Production: ONLY accept real B2C tokens
    if request.headers.get("X-Dev-Auth"):
        raise HTTPException(status_code=403, detail="Dev auth not allowed")
    return _validate_b2c_token(request)


CurrentUser = Annotated[UserClaims, Depends(get_current_user)]


def require_role(*allowed_roles: str):
    async def _check_role(user: CurrentUser) -> None:
        if user.role not in allowed_roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")

    return _check_role


RequireAdmin = Annotated[None, Depends(require_role("admin"))]
RequireScheduler = Annotated[None, Depends(require_role("admin", "scheduler"))]

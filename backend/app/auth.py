import os
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

bearer = HTTPBearer(auto_error=False)


def supabase_settings() -> tuple[str, str]:
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_ANON_KEY")
    if not url or not key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase authentication is not configured",
        )
    return url.rstrip("/"), key


async def current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> dict:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Bearer token required")

    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.get(
                f"{url}/auth/v1/user",
                headers={"apikey": key, "Authorization": f"Bearer {credentials.credentials}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Auth unavailable") from exc

    if response.status_code == 401:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Auth unavailable")

    user = response.json()
    if not user.get("id"):
        raise HTTPException(status_code=401, detail="Invalid token response")
    user["_access_token"] = credentials.credentials
    return user


async def organization_membership(
    organization_id: UUID,
    user: Annotated[dict, Depends(current_user)],
) -> dict:
    url, key = supabase_settings()
    params = {
        "select": "role",
        "organization_id": f"eq.{organization_id}",
        "user_id": f"eq.{user['id']}",
        "limit": "1",
    }
    if os.getenv("SUPABASE_MEMBERSHIP_SCHEMA", "legacy") == "current":
        params["is_active"] = "eq.true"
    else:
        params["disabled_at"] = "is.null"
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.get(
                f"{url}/rest/v1/memberships",
                params=params,
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {user.get('_access_token', '')}",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc

    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=403, detail="Organization membership required")
    return {"user_id": user["id"], "role": rows[0]["role"]}


async def organization_list(user: dict) -> list[dict]:
    url, key = supabase_settings()
    params = {
        "select": "organization_id,role,organizations(name)",
        "user_id": f"eq.{user['id']}",
        "limit": "100",
    }
    if os.getenv("SUPABASE_MEMBERSHIP_SCHEMA", "legacy") == "current":
        params["is_active"] = "eq.true"
    else:
        params["disabled_at"] = "is.null"
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.get(
                f"{url}/rest/v1/memberships",
                params=params,
                headers={"apikey": key, "Authorization": f"Bearer {user['_access_token']}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()

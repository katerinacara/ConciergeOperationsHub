from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import get_settings

bearer = HTTPBearer(auto_error=False)


def supabase_settings() -> tuple[str, str]:
    return get_settings().supabase_credentials()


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
        "select": "id,role" if get_settings().membership_schema == "current" else "role",
        "organization_id": f"eq.{organization_id}",
        "user_id": f"eq.{user['id']}",
        "limit": "1",
    }
    if get_settings().membership_schema == "current":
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
    result = {"user_id": user["id"], "role": rows[0]["role"]}
    if "id" in rows[0]:
        result["membership_id"] = rows[0]["id"]
    return result


async def organization_list(user: dict) -> list[dict]:
    url, key = supabase_settings()
    params = {
        "select": "organization_id,role,organizations(name)",
        "user_id": f"eq.{user['id']}",
        "limit": "100",
    }
    if get_settings().membership_schema == "current":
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


async def organization_members(organization_id: UUID, access_token: str) -> list[dict]:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            headers = {"apikey": key, "Authorization": f"Bearer {access_token}"}
            if get_settings().membership_schema == "current":
                response = await client.post(
                    f"{url}/rest/v1/rpc/list_organization_members",
                    json={"target_organization_id": str(organization_id)},
                    headers=headers,
                )
            else:
                response = await client.get(
                    f"{url}/rest/v1/memberships",
                    params={
                        "select": "user_id,role",
                        "organization_id": f"eq.{organization_id}",
                        "disabled_at": "is.null",
                        "order": "created_at.asc",
                        "limit": "100",
                    },
                    headers=headers,
                )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()


def require_organization_manager(membership: dict) -> None:
    if membership["role"] not in {"OWNER", "MANAGER"}:
        raise HTTPException(status_code=403, detail="Owner or manager role required")

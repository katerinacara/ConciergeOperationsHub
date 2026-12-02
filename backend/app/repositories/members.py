import httpx
from fastapi import HTTPException

from app.auth import supabase_settings


async def deactivate_member(
    organization_id: str,
    membership_id: str,
    access_token: str,
) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.patch(
                f"{url}/rest/v1/memberships",
                params={
                    "select": "id,user_id,role,is_active",
                    "id": f"eq.{membership_id}",
                    "organization_id": f"eq.{organization_id}",
                    "is_active": "eq.true",
                },
                json={"is_active": False},
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc

    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Member deactivation not permitted")
    if response.status_code == 400:
        try:
            error = response.json()
        except ValueError:
            error = {}
        if error.get("code") == "23514":
            raise HTTPException(status_code=409, detail="The organization must retain an active owner")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")

    rows = response.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Active organization member not found")
    return rows[0]


async def update_member_role(
    organization_id: str,
    membership_id: str,
    access_token: str,
    role: str,
) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.patch(
                f"{url}/rest/v1/memberships",
                params={
                    "select": "id,user_id,role,is_active",
                    "id": f"eq.{membership_id}",
                    "organization_id": f"eq.{organization_id}",
                    "is_active": "eq.true",
                },
                json={"role": role},
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc

    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Member role update not permitted")
    if response.status_code == 400:
        try:
            error = response.json()
        except ValueError:
            error = {}
        if error.get("code") == "23514":
            raise HTTPException(status_code=409, detail="The organization must retain an active owner")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")

    rows = response.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Active organization member not found")
    return rows[0]

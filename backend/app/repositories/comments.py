import httpx
from fastapi import HTTPException

from app.auth import supabase_settings


async def list_ticket_comments(organization_id: str, ticket_id: str, access_token: str) -> list[dict]:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/ticket_comments",
                params={
                    "select": "id,ticket_id,author_membership_id,body,created_at",
                    "organization_id": f"eq.{organization_id}",
                    "ticket_id": f"eq.{ticket_id}",
                    "order": "created_at.asc",
                },
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()


async def create_ticket_comment(
    organization_id: str,
    ticket_id: str,
    membership_id: str,
    access_token: str,
    body: str,
) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{url}/rest/v1/ticket_comments",
                params={"select": "id,ticket_id,author_membership_id,body,created_at"},
                json={
                    "organization_id": organization_id,
                    "ticket_id": ticket_id,
                    "author_membership_id": membership_id,
                    "body": body,
                },
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Comment creation not permitted")
    if response.status_code in (400, 409, 422):
        raise HTTPException(status_code=422, detail="Comment data is not valid for this ticket")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=502, detail="Comment was not returned by the database")
    return rows[0]


async def list_ticket_activity(organization_id: str, ticket_id: str, access_token: str) -> list[dict]:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/ticket_activity",
                params={
                    "select": "id,ticket_id,actor_membership_id,event_type,details,created_at",
                    "organization_id": f"eq.{organization_id}",
                    "ticket_id": f"eq.{ticket_id}",
                    "order": "created_at.asc",
                },
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()

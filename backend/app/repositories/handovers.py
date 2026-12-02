import httpx
from fastapi import HTTPException

from app.auth import supabase_settings


async def list_handovers(organization_id: str, access_token: str, limit: int, offset: int) -> list[dict]:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/shift_handovers",
                params={
                    "select": "id,summary,author_membership_id,created_at",
                    "organization_id": f"eq.{organization_id}",
                    "order": "created_at.desc",
                    "limit": str(limit),
                    "offset": str(offset),
                },
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()


async def create_handover(
    organization_id: str,
    membership_id: str,
    access_token: str,
    summary: str,
) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{url}/rest/v1/shift_handovers",
                params={"select": "id,summary,author_membership_id,created_at"},
                json={
                    "organization_id": organization_id,
                    "author_membership_id": membership_id,
                    "summary": summary,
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
        raise HTTPException(status_code=403, detail="Handover creation not permitted")
    if response.status_code in (400, 409, 422):
        raise HTTPException(status_code=422, detail="Handover summary is not valid")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=502, detail="Handover was not returned by the database")
    return rows[0]


async def get_handover(organization_id: str, handover_id: str, access_token: str) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/shift_handovers",
                params={
                    "select": "id,summary,author_membership_id,created_at",
                    "organization_id": f"eq.{organization_id}",
                    "id": f"eq.{handover_id}",
                    "limit": "1",
                },
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Handover not found")
    return rows[0]


async def link_handover_tickets(
    organization_id: str,
    handover_id: str,
    ticket_ids: list[str],
    access_token: str,
) -> list[dict]:
    url, key = supabase_settings()
    ticket_ids = list(dict.fromkeys(ticket_ids))
    headers = {"apikey": key, "Authorization": f"Bearer {access_token}"}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            ticket_response = await client.get(
                f"{url}/rest/v1/tickets",
                params={
                    "select": "id",
                    "organization_id": f"eq.{organization_id}",
                    "id": f"in.({','.join(ticket_ids)})",
                },
                headers=headers,
            )
            if ticket_response.is_error:
                raise HTTPException(status_code=503, detail="Supabase Database unavailable")
            if len(ticket_response.json()) != len(ticket_ids):
                raise HTTPException(status_code=422, detail="Every ticket must belong to this organization")

            existing_response = await client.get(
                f"{url}/rest/v1/shift_handover_tickets",
                params={
                    "select": "ticket_id",
                    "organization_id": f"eq.{organization_id}",
                    "handover_id": f"eq.{handover_id}",
                    "ticket_id": f"in.({','.join(ticket_ids)})",
                },
                headers=headers,
            )
            if existing_response.is_error:
                raise HTTPException(status_code=503, detail="Supabase Database unavailable")
            existing = {row["ticket_id"] for row in existing_response.json()}
            new_links = [
                {"organization_id": organization_id, "handover_id": handover_id, "ticket_id": ticket_id}
                for ticket_id in ticket_ids
                if ticket_id not in existing
            ]
            if not new_links:
                return []

            response = await client.post(
                f"{url}/rest/v1/shift_handover_tickets",
                params={"select": "handover_id,ticket_id"},
                json=new_links,
                headers={**headers, "Prefer": "return=representation"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Handover ticket update not permitted")
    if response.status_code in (400, 409, 422):
        raise HTTPException(status_code=422, detail="Ticket links are not valid for this handover")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()


async def update_handover_summary(
    organization_id: str,
    handover_id: str,
    access_token: str,
    summary: str,
) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.patch(
                f"{url}/rest/v1/shift_handovers",
                params={
                    "select": "id,summary,author_membership_id,created_at",
                    "organization_id": f"eq.{organization_id}",
                    "id": f"eq.{handover_id}",
                },
                json={"summary": summary},
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Handover update not permitted")
    if response.status_code in (400, 422):
        raise HTTPException(status_code=422, detail="Handover summary is not valid")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Handover not found")
    return rows[0]


async def list_handover_tickets(organization_id: str, handover_id: str, access_token: str) -> list[dict]:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/shift_handover_tickets",
                params={
                    "select": "ticket_id",
                    "organization_id": f"eq.{organization_id}",
                    "handover_id": f"eq.{handover_id}",
                },
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()

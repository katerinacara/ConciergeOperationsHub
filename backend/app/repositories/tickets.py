import os

import httpx
from fastapi import HTTPException

from app.auth import supabase_settings
from app.schemas.tickets import TicketCreate, TicketStatus


async def create_ticket(
    organization_id: str,
    user_id: str,
    access_token: str,
    ticket: TicketCreate,
) -> dict:
    url, key = supabase_settings()
    payload = ticket.model_dump(mode="json")
    current_schema = os.getenv("SUPABASE_MEMBERSHIP_SCHEMA", "legacy") == "current"
    if current_schema:
        async with httpx.AsyncClient(timeout=5) as client:
            membership_response = await client.get(
                f"{url}/rest/v1/memberships",
                params={
                    "select": "id",
                    "organization_id": f"eq.{organization_id}",
                    "user_id": f"eq.{user_id}",
                    "is_active": "eq.true",
                    "limit": "1",
                },
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
        if membership_response.is_error:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable")
        memberships = membership_response.json()
        if not memberships:
            raise HTTPException(status_code=403, detail="Organization membership required")
        payload["created_by_membership_id"] = memberships[0]["id"]
        payload["department_id"] = payload.pop("assigned_department_id")
        payload["assigned_membership_id"] = None
        source_type = payload.pop("source_type")
        payload["source"] = "MANUAL" if source_type == "FRONT_DESK" else source_type
        payload.pop("assigned_user_id")
        payload.pop("category")
    else:
        payload.update(created_by=user_id)
    payload.update(organization_id=organization_id, status="NEW")
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{url}/rest/v1/tickets",
                json=payload,
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc

    if response.status_code in (401, 403):
        raise HTTPException(status_code=response.status_code, detail="Ticket creation not permitted")
    if response.status_code in (400, 409, 422):
        raise HTTPException(status_code=422, detail="Ticket data violates database rules")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")

    rows = response.json()
    if not rows:
        raise HTTPException(status_code=502, detail="Ticket was not returned by the database")
    return rows[0]


async def list_tickets(
    organization_id: str,
    access_token: str,
    *,
    status: str | None,
    limit: int,
    offset: int,
) -> list[dict]:
    url, key = supabase_settings()
    params: dict[str, str] = {
        "select": "id,title,description,status,priority,due_at,created_at,updated_at",
        "organization_id": f"eq.{organization_id}",
        "order": "updated_at.desc",
        "limit": str(limit),
        "offset": str(offset),
    }
    if status:
        params["status"] = f"eq.{status}"

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/tickets",
                params=params,
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc

    if response.status_code in (401, 403):
        raise HTTPException(status_code=response.status_code, detail="Ticket access not permitted")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()


async def get_ticket(
    organization_id: str,
    ticket_id: str,
    access_token: str,
) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/tickets",
                params={
                    "select": "id,title,description,status,priority,due_at,created_at,updated_at",
                    "organization_id": f"eq.{organization_id}",
                    "id": f"eq.{ticket_id}",
                    "limit": "1",
                },
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc

    if response.status_code in (401, 403):
        raise HTTPException(status_code=response.status_code, detail="Ticket access not permitted")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return rows[0]


async def update_ticket_status(
    organization_id: str,
    ticket_id: str,
    access_token: str,
    status: TicketStatus,
) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.patch(
                f"{url}/rest/v1/tickets",
                params={
                    "organization_id": f"eq.{organization_id}",
                    "id": f"eq.{ticket_id}",
                },
                json={"status": status.value},
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc

    if response.status_code in (401, 403):
        raise HTTPException(status_code=response.status_code, detail="Ticket update not permitted")
    if response.status_code in (400, 409, 422):
        raise HTTPException(status_code=422, detail="Ticket status is not valid for this database")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return rows[0]

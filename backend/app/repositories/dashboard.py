import asyncio
from datetime import UTC, datetime

import httpx
from fastapi import HTTPException

from app.auth import supabase_settings
from app.repositories.tickets import list_tickets


async def _count_tickets(
    client: httpx.AsyncClient,
    url: str,
    key: str,
    access_token: str,
    organization_id: str,
    filters: dict[str, str],
) -> int:
    params = {
        "select": "id",
        "organization_id": f"eq.{organization_id}",
        "limit": "1",
        **filters,
    }
    response = await client.get(
        f"{url}/rest/v1/tickets",
        params=params,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {access_token}",
            "Prefer": "count=exact",
            "Range": "0-0",
        },
    )
    if response.status_code in (401, 403):
        raise HTTPException(status_code=response.status_code, detail="Ticket access not permitted")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    total = response.headers.get("content-range", "*/0").rsplit("/", 1)[-1]
    return int(total) if total.isdecimal() else 0


async def organization_dashboard(organization_id: str, access_token: str) -> dict:
    url, key = supabase_settings()
    now = datetime.now(UTC).isoformat()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            open_count, overdue_count, waiting_count = await asyncio.gather(
                _count_tickets(
                    client, url, key, access_token, organization_id,
                    {"status": "in.(NEW,OPEN,IN_PROGRESS,WAITING)"},
                ),
                _count_tickets(
                    client, url, key, access_token, organization_id,
                    {"due_at": f"lt.{now}", "status": "not.in.(COMPLETED,CANCELLED)"},
                ),
                _count_tickets(
                    client, url, key, access_token, organization_id,
                    {"status": "eq.WAITING"},
                ),
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc

    recent_tickets = await list_tickets(
        organization_id, access_token, status=None, limit=5, offset=0
    )
    return {
        "open_count": open_count,
        "overdue_count": overdue_count,
        "waiting_count": waiting_count,
        "recent_tickets": recent_tickets,
    }

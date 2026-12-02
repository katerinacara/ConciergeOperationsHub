import httpx
from fastapi import HTTPException

from app.auth import supabase_settings
from app.config import get_settings
from app.schemas.tickets import TicketAssignmentUpdate, TicketCreate, TicketStatus


def ticket_select_columns(current_schema: bool) -> str:
    assignment_columns = "assigned_membership_id,department_id" if current_schema else "assigned_user_id,assigned_department_id"
    return f"id,title,description,category,status,priority,due_at,created_at,updated_at,{assignment_columns}"


async def shape_ticket(ticket: dict, organization_id: str, access_token: str) -> dict:
    result = dict(ticket)
    if get_settings().membership_schema == "current":
        membership_id = result.pop("assigned_membership_id", None)
        result["assigned_department_id"] = result.pop("department_id", None)
        result["assigned_user_id"] = None
        if membership_id:
            url, key = supabase_settings()
            try:
                async with httpx.AsyncClient(timeout=5) as client:
                    response = await client.get(
                        f"{url}/rest/v1/memberships",
                        params={
                            "select": "user_id",
                            "id": f"eq.{membership_id}",
                            "organization_id": f"eq.{organization_id}",
                            "limit": "1",
                        },
                        headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
                    )
            except httpx.HTTPError as exc:
                raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
            if response.is_error:
                raise HTTPException(status_code=503, detail="Supabase Database unavailable")
            rows = response.json()
            if rows:
                result["assigned_user_id"] = rows[0]["user_id"]
    return result


async def create_ticket(
    organization_id: str,
    membership: dict,
    access_token: str,
    ticket: TicketCreate,
) -> dict:
    url, key = supabase_settings()
    payload = ticket.model_dump(mode="json")
    current_schema = get_settings().membership_schema == "current"
    assignee_user_id = payload.get("assigned_user_id")
    department_id = payload.get("assigned_department_id")
    if (assignee_user_id or department_id) and membership["role"] not in {"OWNER", "MANAGER"}:
        raise HTTPException(status_code=403, detail="Only an owner or manager can assign tickets")

    if department_id:
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                department_params = {
                    "select": "id",
                    "id": f"eq.{department_id}",
                    "organization_id": f"eq.{organization_id}",
                    "limit": "1",
                }
                if current_schema:
                    department_params["is_active"] = "eq.true"
                department_response = await client.get(
                    f"{url}/rest/v1/departments",
                    params=department_params,
                    headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
                )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
        if department_response.is_error:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable")
        if not department_response.json():
            raise HTTPException(status_code=422, detail="Department must belong to this organization")

    assigned_membership_id = None
    if assignee_user_id:
        membership_params = {
            "select": "id" if current_schema else "user_id",
            "organization_id": f"eq.{organization_id}",
            "user_id": f"eq.{assignee_user_id}",
            "limit": "1",
        }
        membership_params["is_active" if current_schema else "disabled_at"] = (
            "eq.true" if current_schema else "is.null"
        )
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                assignee_response = await client.get(
                    f"{url}/rest/v1/memberships",
                    params=membership_params,
                    headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
                )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
        if assignee_response.is_error:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable")
        assignees = assignee_response.json()
        if not assignees:
            raise HTTPException(status_code=422, detail="Assignee must be an active member of this organization")
        if current_schema:
            assigned_membership_id = assignees[0]["id"]

    if current_schema:
        if payload["description"] is None:
            payload["description"] = ""
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                membership_response = await client.get(
                    f"{url}/rest/v1/memberships",
                    params={
                        "select": "id",
                        "organization_id": f"eq.{organization_id}",
                        "user_id": f"eq.{membership['user_id']}",
                        "is_active": "eq.true",
                        "limit": "1",
                    },
                    headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
                )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
        if membership_response.is_error:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable")
        memberships = membership_response.json()
        if not memberships:
            raise HTTPException(status_code=403, detail="Organization membership required")
        payload["created_by_membership_id"] = memberships[0]["id"]
        payload["department_id"] = payload.pop("assigned_department_id")
        payload["assigned_membership_id"] = assigned_membership_id
        source_type = payload.pop("source_type")
        payload["source"] = "MANUAL" if source_type == "FRONT_DESK" else source_type
        payload.pop("assigned_user_id")
    else:
        payload.update(created_by=membership["user_id"])
    payload.update(organization_id=organization_id, status="NEW")
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{url}/rest/v1/tickets",
                params={"select": ticket_select_columns(current_schema)},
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
    return await shape_ticket(rows[0], organization_id, access_token)


async def list_tickets(
    organization_id: str,
    access_token: str,
    *,
    status: str | None,
    limit: int,
    offset: int,
    category: str | None = None,
) -> list[dict]:
    url, key = supabase_settings()
    params: dict[str, str] = {
        "select": "id,title,description,category,status,priority,due_at,created_at,updated_at",
        "organization_id": f"eq.{organization_id}",
        "order": "updated_at.desc",
        "limit": str(limit),
        "offset": str(offset),
    }
    if status:
        params["status"] = f"eq.{status}"
    if category:
        params["category"] = f"eq.{category}"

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
    current_schema = get_settings().membership_schema == "current"
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/tickets",
                params={
                    "select": ticket_select_columns(current_schema),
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
    return await shape_ticket(rows[0], organization_id, access_token)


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
                    "select": ticket_select_columns(get_settings().membership_schema == "current"),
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
    return await shape_ticket(rows[0], organization_id, access_token)


async def update_ticket_assignment(
    organization_id: str,
    ticket_id: str,
    access_token: str,
    assignment: TicketAssignmentUpdate,
) -> dict:
    url, key = supabase_settings()
    current_schema = get_settings().membership_schema == "current"
    payload: dict[str, str | None] = {}
    department_id = str(assignment.assigned_department_id) if assignment.assigned_department_id else None
    user_id = str(assignment.assigned_user_id) if assignment.assigned_user_id else None

    if department_id:
        params = {
            "select": "id",
            "id": f"eq.{department_id}",
            "organization_id": f"eq.{organization_id}",
            "limit": "1",
        }
        if current_schema:
            params["is_active"] = "eq.true"
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(
                    f"{url}/rest/v1/departments",
                    params=params,
                    headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
                )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
        if response.is_error:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable")
        if not response.json():
            raise HTTPException(status_code=422, detail="Department must be active in this organization")

    assigned_membership_id = None
    if user_id:
        params = {
            "select": "id" if current_schema else "user_id",
            "organization_id": f"eq.{organization_id}",
            "user_id": f"eq.{user_id}",
            "limit": "1",
            "is_active" if current_schema else "disabled_at": "eq.true" if current_schema else "is.null",
        }
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(
                    f"{url}/rest/v1/memberships",
                    params=params,
                    headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
                )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
        if response.is_error:
            raise HTTPException(status_code=503, detail="Supabase Database unavailable")
        rows = response.json()
        if not rows:
            raise HTTPException(status_code=422, detail="Assignee must be an active member of this organization")
        if current_schema:
            assigned_membership_id = rows[0]["id"]

    if current_schema:
        payload.update(assigned_membership_id=assigned_membership_id, department_id=department_id)
    else:
        payload.update(assigned_user_id=user_id, assigned_department_id=department_id)

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.patch(
                f"{url}/rest/v1/tickets",
                params={
                    "organization_id": f"eq.{organization_id}",
                    "id": f"eq.{ticket_id}",
                    "select": ticket_select_columns(current_schema),
                },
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
        raise HTTPException(status_code=403, detail="Ticket assignment not permitted")
    if response.status_code in (400, 409, 422):
        raise HTTPException(status_code=422, detail="Ticket assignment is not valid")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return await shape_ticket(rows[0], organization_id, access_token)

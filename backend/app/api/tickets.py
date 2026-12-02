from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status

from app.auth import current_user, organization_membership
from app.repositories.tickets import create_ticket, get_ticket, list_tickets, update_ticket_status
from app.schemas.tickets import TicketCreate, TicketStatusUpdate

router = APIRouter(prefix="/organizations/{organization_id}/tickets", tags=["tickets"])


@router.get("")
async def list_organization_tickets(
    organization_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
    status_filter: Annotated[str | None, Query(alias="status", min_length=1, max_length=40)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[dict]:
    return await list_tickets(
        str(organization_id),
        user["_access_token"],
        status=status_filter,
        limit=limit,
        offset=offset,
    )


@router.get("/{ticket_id}")
async def get_organization_ticket(
    organization_id: UUID,
    ticket_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    return await get_ticket(str(organization_id), str(ticket_id), user["_access_token"])


@router.patch("/{ticket_id}/status")
async def change_organization_ticket_status(
    organization_id: UUID,
    ticket_id: UUID,
    update: TicketStatusUpdate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    return await update_ticket_status(
        str(organization_id), str(ticket_id), user["_access_token"], update.status
    )


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_organization_ticket(
    organization_id: UUID,
    ticket: TicketCreate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    return await create_ticket(
        str(organization_id), membership["user_id"], user["_access_token"], ticket
    )

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status

from app.auth import current_user, organization_membership, require_organization_manager
from app.repositories.tickets import (
    create_ticket,
    get_ticket,
    list_tickets,
    update_ticket_assignment,
    update_ticket_status,
)
from app.schemas.tickets import TicketAssignmentUpdate, TicketCreate, TicketStatus, TicketStatusUpdate

router = APIRouter(prefix="/organizations/{organization_id}/tickets", tags=["tickets"])


@router.get("")
async def list_organization_tickets(
    organization_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
    status_filter: Annotated[TicketStatus | None, Query(alias="status")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    category_filter: Annotated[str | None, Query(alias="category", min_length=1, max_length=80)] = None,
) -> list[dict]:
    return await list_tickets(
        str(organization_id),
        user["_access_token"],
        status=status_filter,
        limit=limit,
        offset=offset,
        category=category_filter.strip() if category_filter else None,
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


@router.patch("/{ticket_id}/assignment")
async def change_organization_ticket_assignment(
    organization_id: UUID,
    ticket_id: UUID,
    assignment: TicketAssignmentUpdate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_organization_manager(membership)
    return await update_ticket_assignment(
        str(organization_id), str(ticket_id), user["_access_token"], assignment
    )


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_organization_ticket(
    organization_id: UUID,
    ticket: TicketCreate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    return await create_ticket(
        str(organization_id), membership, user["_access_token"], ticket
    )

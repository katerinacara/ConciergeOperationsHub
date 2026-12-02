from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status

from app.auth import current_user, organization_membership
from app.config import require_current_schema
from app.repositories.handovers import (
    create_handover,
    get_handover,
    link_handover_tickets,
    list_handover_tickets,
    list_handovers,
    update_handover_summary,
)
from app.schemas.operations import ShiftHandoverCreate, ShiftHandoverTicketLink

router = APIRouter(prefix="/organizations/{organization_id}/handovers", tags=["shift handovers"])


@router.get("")
async def get_organization_handovers(
    organization_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[dict]:
    require_current_schema()
    return await list_handovers(str(organization_id), user["_access_token"], limit, offset)


@router.post("", status_code=status.HTTP_201_CREATED)
async def add_organization_handover(
    organization_id: UUID,
    handover: ShiftHandoverCreate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_current_schema()
    return await create_handover(
        str(organization_id), membership["membership_id"], user["_access_token"], handover.summary
    )


@router.get("/{handover_id}")
async def get_organization_handover(
    organization_id: UUID,
    handover_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_current_schema()
    handover = await get_handover(str(organization_id), str(handover_id), user["_access_token"])
    handover["ticket_ids"] = [
        row["ticket_id"]
        for row in await list_handover_tickets(
            str(organization_id), str(handover_id), user["_access_token"]
        )
    ]
    return handover


@router.patch("/{handover_id}")
async def edit_organization_handover(
    organization_id: UUID,
    handover_id: UUID,
    handover: ShiftHandoverCreate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_current_schema()
    return await update_handover_summary(
        str(organization_id), str(handover_id), user["_access_token"], handover.summary
    )


@router.post("/{handover_id}/tickets")
async def attach_tickets_to_handover(
    organization_id: UUID,
    handover_id: UUID,
    link: ShiftHandoverTicketLink,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> list[dict]:
    require_current_schema()
    await get_handover(str(organization_id), str(handover_id), user["_access_token"])
    return await link_handover_tickets(
        str(organization_id), str(handover_id), [str(ticket_id) for ticket_id in link.ticket_ids], user["_access_token"]
    )

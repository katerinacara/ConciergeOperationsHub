from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.auth import current_user, organization_membership
from app.repositories.tickets import create_ticket
from app.schemas.tickets import TicketCreate

router = APIRouter(prefix="/organizations/{organization_id}/tickets", tags=["tickets"])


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

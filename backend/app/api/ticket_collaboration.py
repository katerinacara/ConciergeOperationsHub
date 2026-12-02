from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.auth import current_user, organization_membership
from app.config import require_current_schema
from app.repositories.comments import create_ticket_comment, list_ticket_activity, list_ticket_comments
from app.repositories.tickets import get_ticket
from app.schemas.operations import TicketCommentCreate

router = APIRouter(prefix="/organizations/{organization_id}/tickets/{ticket_id}", tags=["ticket collaboration"])


@router.get("/comments")
async def get_ticket_comments(
    organization_id: UUID,
    ticket_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> list[dict]:
    require_current_schema()
    await get_ticket(str(organization_id), str(ticket_id), user["_access_token"])
    return await list_ticket_comments(str(organization_id), str(ticket_id), user["_access_token"])


@router.post("/comments", status_code=status.HTTP_201_CREATED)
async def add_ticket_comment(
    organization_id: UUID,
    ticket_id: UUID,
    comment: TicketCommentCreate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_current_schema()
    await get_ticket(str(organization_id), str(ticket_id), user["_access_token"])
    return await create_ticket_comment(
        str(organization_id),
        str(ticket_id),
        membership["membership_id"],
        user["_access_token"],
        comment.body,
    )


@router.get("/activity")
async def get_ticket_activity(
    organization_id: UUID,
    ticket_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> list[dict]:
    require_current_schema()
    await get_ticket(str(organization_id), str(ticket_id), user["_access_token"])
    return await list_ticket_activity(str(organization_id), str(ticket_id), user["_access_token"])

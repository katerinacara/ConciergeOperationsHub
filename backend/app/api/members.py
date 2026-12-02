from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends

from app.auth import current_user, organization_members, organization_membership

router = APIRouter(prefix="/organizations/{organization_id}/members", tags=["members"])


@router.get("")
async def list_organization_members(
    organization_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> list[dict]:
    return await organization_members(organization_id, user["_access_token"])

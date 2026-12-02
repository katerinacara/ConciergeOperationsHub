from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends

from app.auth import current_user, organization_membership
from app.repositories.dashboard import organization_dashboard

router = APIRouter(prefix="/organizations/{organization_id}/dashboard", tags=["dashboard"])


@router.get("/summary")
async def get_organization_dashboard(
    organization_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    return await organization_dashboard(str(organization_id), user["_access_token"])

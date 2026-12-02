from typing import Annotated

from fastapi import APIRouter, Depends

from app.auth import current_user, organization_list

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.get("")
async def list_my_organizations(
    user: Annotated[dict, Depends(current_user)],
) -> list[dict]:
    return await organization_list(user)

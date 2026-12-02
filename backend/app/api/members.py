from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.auth import current_user, organization_members, organization_membership
from app.config import require_current_schema
from app.repositories.members import deactivate_member, update_member_role
from app.schemas.members import MemberRoleUpdate

router = APIRouter(prefix="/organizations/{organization_id}/members", tags=["members"])


@router.get("")
async def list_organization_members(
    organization_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> list[dict]:
    return await organization_members(organization_id, user["_access_token"])


@router.post("/{membership_id}/deactivate")
async def deactivate_organization_member(
    organization_id: UUID,
    membership_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_current_schema()
    if membership["role"] != "OWNER":
        raise HTTPException(status_code=403, detail="Only an owner can deactivate organization members")
    return await deactivate_member(
        str(organization_id), str(membership_id), user["_access_token"]
    )


@router.patch("/{membership_id}/role")
async def update_organization_member_role(
    organization_id: UUID,
    membership_id: UUID,
    update: MemberRoleUpdate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_current_schema()
    if membership["role"] != "OWNER":
        raise HTTPException(status_code=403, detail="Only an owner can change member roles")
    result = await update_member_role(
        str(organization_id), str(membership_id), user["_access_token"], update.role.value
    )
    return {"membership_id": result["id"], "user_id": result["user_id"], "role": result["role"], "is_active": result["is_active"]}

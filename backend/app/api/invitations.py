from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.auth import current_user, organization_membership, require_organization_manager
from app.config import require_current_schema
from app.repositories.invitations import (
    create_invitation,
    list_invitations,
    redeem_invitation,
    revoke_invitation,
)
from app.schemas.operations import InvitationCreate, InvitationRedeem

router = APIRouter(prefix="/organizations/{organization_id}/invitations", tags=["invitations"])
redemption_router = APIRouter(prefix="/invitations", tags=["invitations"])


@router.get("")
async def get_organization_invitations(
    organization_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> list[dict]:
    require_current_schema()
    require_organization_manager(membership)
    return await list_invitations(str(organization_id), user["_access_token"])


@router.post("", status_code=status.HTTP_201_CREATED)
async def invite_organization_member(
    organization_id: UUID,
    invitation: InvitationCreate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_current_schema()
    require_organization_manager(membership)
    if invitation.role == "MANAGER" and membership["role"] != "OWNER":
        raise HTTPException(status_code=403, detail="Only an owner can invite a manager")
    return await create_invitation(
        str(organization_id),
        membership["membership_id"],
        user["_access_token"],
        invitation.email,
        invitation.role,
        invitation.expires_in_days,
    )


@router.delete("/{invitation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_organization_invitation(
    organization_id: UUID,
    invitation_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> Response:
    require_current_schema()
    require_organization_manager(membership)
    await revoke_invitation(str(organization_id), str(invitation_id), user["_access_token"])
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@redemption_router.post("/redeem")
async def redeem_organization_invitation(
    invitation: InvitationRedeem,
    user: Annotated[dict, Depends(current_user)],
) -> dict:
    require_current_schema()
    return await redeem_invitation(user["_access_token"], invitation.token)

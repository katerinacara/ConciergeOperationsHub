import hashlib
from datetime import UTC, datetime, timedelta
import secrets

import httpx
from fastapi import HTTPException

from app.auth import supabase_settings
from app.schemas.operations import InvitationRole


async def list_invitations(organization_id: str, access_token: str) -> list[dict]:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/invitations",
                params={
                    "select": "id,organization_id,email,role,expires_at,created_at",
                    "organization_id": f"eq.{organization_id}",
                    "accepted_at": "is.null",
                    "expires_at": f"gt.{datetime.now(UTC).isoformat()}",
                    "order": "created_at.desc",
                },
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Invitation access not permitted")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()


async def create_invitation(
    organization_id: str,
    membership_id: str,
    access_token: str,
    email: str,
    role: InvitationRole,
    expires_in_days: int,
) -> dict:
    url, key = supabase_settings()
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = datetime.now(UTC)
    expiry_adjustment = timedelta(minutes=1) if expires_in_days in {1, 30} else timedelta()
    expires_at = now + timedelta(days=expires_in_days)
    expires_at += expiry_adjustment if expires_in_days == 1 else -expiry_adjustment

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{url}/rest/v1/invitations",
                params={"select": "id,organization_id,email,role,expires_at,created_at"},
                json={
                    "organization_id": organization_id,
                    "email": email,
                    "role": role.value,
                    "token_hash": token_hash,
                    "expires_at": expires_at.isoformat(),
                    "invited_by_membership_id": membership_id,
                },
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Invitation creation not permitted")
    if response.status_code == 409:
        raise HTTPException(status_code=409, detail="An invitation already exists or the token collided")
    if response.status_code in (400, 422):
        raise HTTPException(status_code=422, detail="Invitation data is not valid")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=502, detail="Invitation was not returned by the database")
    return {"invitation": rows[0], "token": token}


async def redeem_invitation(access_token: str, token: str) -> dict:
    url, key = supabase_settings()
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{url}/rest/v1/rpc/redeem_organization_invite",
                json={"invite_token_hash": token_hash},
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.status_code in (400, 401, 403, 404, 409, 422):
        raise HTTPException(status_code=422, detail="Invitation is invalid, expired, or belongs to another email")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    organization_id = response.json()
    if not organization_id:
        raise HTTPException(status_code=422, detail="Invitation could not be redeemed")
    return {"organization_id": organization_id}


async def revoke_invitation(organization_id: str, invitation_id: str, access_token: str) -> None:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.delete(
                f"{url}/rest/v1/invitations",
                params={
                    "id": f"eq.{invitation_id}",
                    "organization_id": f"eq.{organization_id}",
                    "select": "id",
                },
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Invitation revocation not permitted")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    if not response.json():
        raise HTTPException(status_code=404, detail="Invitation not found")

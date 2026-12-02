from typing import Annotated
from uuid import UUID

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.tickets import router as tickets_router
from app.api.organizations import router as organizations_router
from app.api.departments import router as departments_router
from app.api.ticket_collaboration import router as ticket_collaboration_router
from app.api.handovers import router as handovers_router
from app.api.invitations import router as invitations_router
from app.api.invitations import redemption_router as invitation_redemption_router
from app.api.members import router as members_router
from app.api.dashboard import router as dashboard_router
from app.auth import organization_membership
from app.config import get_settings

settings = get_settings()

app = FastAPI(
    title="Concierge Operations Hub API",
    version="0.1.0",
    description="Hotel operations API for tickets and shift handovers.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_allowed_origins),
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(tickets_router)
app.include_router(organizations_router)
app.include_router(departments_router)
app.include_router(ticket_collaboration_router)
app.include_router(handovers_router)
app.include_router(invitations_router)
app.include_router(invitation_redemption_router)
app.include_router(members_router)
app.include_router(dashboard_router)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/organizations/{organization_id}/me", tags=["organizations"])
async def organization_context(
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    return membership

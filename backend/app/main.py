from typing import Annotated
from uuid import UUID

import os

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.tickets import router as tickets_router
from app.api.organizations import router as organizations_router
from app.auth import organization_membership

app = FastAPI(
    title="Concierge Operations Hub API",
    version="0.1.0",
    description="Hotel operations API for tickets and shift handovers.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "CORS_ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(tickets_router)
app.include_router(organizations_router)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/organizations/{organization_id}/me", tags=["organizations"])
async def organization_context(
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    return membership

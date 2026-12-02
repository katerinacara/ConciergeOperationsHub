from datetime import datetime
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints


CommentBody = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10000)]
HandoverSummary = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10000)]
InvitationEmail = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        min_length=3,
        max_length=320,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    ),
]


class TicketCommentCreate(BaseModel):
    body: CommentBody


class ShiftHandoverCreate(BaseModel):
    summary: HandoverSummary


class ShiftHandoverTicketLink(BaseModel):
    ticket_ids: list[UUID] = Field(min_length=1, max_length=50)


class InvitationRole(StrEnum):
    MANAGER = "MANAGER"
    STAFF = "STAFF"


class InvitationCreate(BaseModel):
    email: InvitationEmail
    role: InvitationRole = InvitationRole.STAFF
    expires_in_days: int = Field(default=7, ge=1, le=30)


class InvitationRedeem(BaseModel):
    token: Annotated[str, StringConstraints(min_length=20, max_length=200)]


class InvitationView(BaseModel):
    id: UUID
    organization_id: UUID
    email: str
    role: InvitationRole
    expires_at: datetime
    created_at: datetime

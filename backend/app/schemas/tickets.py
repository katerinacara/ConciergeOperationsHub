from datetime import datetime
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, StringConstraints


class TicketPriority(StrEnum):
    LOW = "LOW"
    NORMAL = "NORMAL"
    HIGH = "HIGH"
    URGENT = "URGENT"


class TicketStatus(StrEnum):
    NEW = "NEW"
    OPEN = "OPEN"
    IN_PROGRESS = "IN_PROGRESS"
    WAITING = "WAITING"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class TicketSource(StrEnum):
    FRONT_DESK = "FRONT_DESK"
    PHONE = "PHONE"
    EMAIL = "EMAIL"
    WHATSAPP = "WHATSAPP"
    OTHER = "OTHER"


TicketTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
TicketDescription = Annotated[str, StringConstraints(max_length=10000)] | None
TicketCategory = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)] | None


class TicketCreate(BaseModel):
    title: TicketTitle
    description: TicketDescription = None
    priority: TicketPriority = TicketPriority.NORMAL
    source_type: TicketSource = TicketSource.FRONT_DESK
    category: TicketCategory = None
    assigned_user_id: UUID | None = None
    assigned_department_id: UUID | None = None
    due_at: datetime | None = None


class TicketStatusUpdate(BaseModel):
    status: TicketStatus


class TicketAssignmentUpdate(BaseModel):
    assigned_user_id: UUID | None = None
    assigned_department_id: UUID | None = None

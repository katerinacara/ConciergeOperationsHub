from enum import StrEnum

from pydantic import BaseModel


class OrganizationRole(StrEnum):
    OWNER = "OWNER"
    MANAGER = "MANAGER"
    STAFF = "STAFF"


class MemberRoleUpdate(BaseModel):
    role: OrganizationRole

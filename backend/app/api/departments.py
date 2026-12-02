from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.auth import current_user, organization_membership, require_organization_manager
from app.repositories.departments import create_department, list_departments, update_department
from app.schemas.departments import DepartmentCreate, DepartmentUpdate

router = APIRouter(prefix="/organizations/{organization_id}/departments", tags=["departments"])


@router.get("")
async def get_organization_departments(
    organization_id: UUID,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> list[dict]:
    return await list_departments(str(organization_id), user["_access_token"])


@router.post("", status_code=status.HTTP_201_CREATED)
async def add_organization_department(
    organization_id: UUID,
    department: DepartmentCreate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_organization_manager(membership)
    return await create_department(str(organization_id), user["_access_token"], department.name)


@router.patch("/{department_id}")
async def rename_organization_department(
    organization_id: UUID,
    department_id: UUID,
    department: DepartmentUpdate,
    user: Annotated[dict, Depends(current_user)],
    membership: Annotated[dict, Depends(organization_membership)],
) -> dict:
    require_organization_manager(membership)
    return await update_department(
        str(organization_id), str(department_id), user["_access_token"], department.name
    )

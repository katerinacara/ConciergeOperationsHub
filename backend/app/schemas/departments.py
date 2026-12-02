from typing import Annotated

from pydantic import BaseModel, StringConstraints


DepartmentName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class DepartmentCreate(BaseModel):
    name: DepartmentName


class DepartmentUpdate(BaseModel):
    name: DepartmentName

import httpx
from fastapi import HTTPException

from app.auth import supabase_settings


async def list_departments(organization_id: str, access_token: str) -> list[dict]:
    url, key = supabase_settings()
    params = {
        "select": "id,name",
        "organization_id": f"eq.{organization_id}",
        "order": "name.asc",
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{url}/rest/v1/departments",
                params=params,
                headers={"apikey": key, "Authorization": f"Bearer {access_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    return response.json()


async def create_department(organization_id: str, access_token: str, name: str) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{url}/rest/v1/departments",
                params={"select": "id,name"},
                json={"organization_id": organization_id, "name": name},
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Department creation not permitted")
    if response.status_code == 409:
        raise HTTPException(status_code=409, detail="A department with this name already exists")
    if response.status_code in (400, 422):
        raise HTTPException(status_code=422, detail="Department data is not valid")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=502, detail="Department was not returned by the database")
    return rows[0]


async def update_department(
    organization_id: str,
    department_id: str,
    access_token: str,
    name: str,
) -> dict:
    url, key = supabase_settings()
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.patch(
                f"{url}/rest/v1/departments",
                params={
                    "id": f"eq.{department_id}",
                    "organization_id": f"eq.{organization_id}",
                    "select": "id,name",
                },
                json={"name": name},
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {access_token}",
                    "Prefer": "return=representation",
                },
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable") from exc
    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Department update not permitted")
    if response.status_code == 409:
        raise HTTPException(status_code=409, detail="A department with this name already exists")
    if response.status_code in (400, 422):
        raise HTTPException(status_code=422, detail="Department data is not valid")
    if response.is_error:
        raise HTTPException(status_code=503, detail="Supabase Database unavailable")
    rows = response.json()
    if not rows:
        raise HTTPException(status_code=404, detail="Department not found")
    return rows[0]

# FastAPI backend

The API lives in `backend/` and verifies Supabase access tokens before reading
organization data. Each organization-scoped request checks membership, and
PostgREST receives the caller's access token so database row-level security
continues to apply.

## Local setup (PowerShell)

From the repository root:

```powershell
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Set `SUPABASE_ANON_KEY` in `backend/.env` to the local Supabase anon key. Keep
the file private; `.env` files are ignored by Git. Then create the environment
and start the server:

```powershell
py -m venv backend/.venv
backend/.venv/Scripts/python -m pip install -r backend/requirements.txt
backend/.venv/Scripts/python -m uvicorn app.main:app --app-dir backend --env-file backend/.env --reload --port 8000
```

The interactive API reference is available at `http://127.0.0.1:8000/docs`.
`GET /health` is a liveness check and does not require Supabase credentials.

## Configuration

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL, such as the local API URL above |
| `SUPABASE_ANON_KEY` | Public anon/publishable API key; never use a service-role key |
| `SUPABASE_MEMBERSHIP_SCHEMA` | `current` uses `memberships.is_active`; `legacy` uses `memberships.disabled_at` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated trusted frontend origins |

Use `current` for the local schema migrations and `legacy` only when connecting
to the recovered legacy schema. The two schemas are not interchangeable. Do
not push the draft local migrations to the hosted project until its schema has
been reconciled.

## Implemented endpoints

- `GET /health`
- `GET /organizations` — organizations for the authenticated member
- `GET /organizations/{organization_id}/me` — membership context
- `GET /organizations/{organization_id}/dashboard/summary` — tenant-scoped ticket counts and latest tickets
- `GET /organizations/{organization_id}/departments` — list departments
- `GET /organizations/{organization_id}/members` — active members with organization-visible email/display name and role
- `POST /organizations/{organization_id}/members/{membership_id}/deactivate` — owner-only access removal; preserves historical references and the last active owner
- `PATCH /organizations/{organization_id}/members/{membership_id}/role` — owner-only role changes; the last active owner cannot be demoted
- `POST /organizations/{organization_id}/departments` — manager creates a department
- `PATCH /organizations/{organization_id}/departments/{department_id}` — manager renames a department
- `POST /organizations/{organization_id}/tickets` — create a ticket with optional category
- `GET /organizations/{organization_id}/tickets` — list with `status`, `category`, `limit`, and `offset`
- `GET /organizations/{organization_id}/tickets/{ticket_id}` — ticket details
- `PATCH /organizations/{organization_id}/tickets/{ticket_id}/status` — change status
- `PATCH /organizations/{organization_id}/tickets/{ticket_id}/assignment` — assign an active organization member and/or department (owner/manager)
- `GET /organizations/{organization_id}/tickets/{ticket_id}/comments` — list comments
- `POST /organizations/{organization_id}/tickets/{ticket_id}/comments` — add a comment
- `GET /organizations/{organization_id}/tickets/{ticket_id}/activity` — read immutable activity events
- `GET /organizations/{organization_id}/handovers` — list shift handovers
- `POST /organizations/{organization_id}/handovers` — create a handover
- `GET /organizations/{organization_id}/handovers/{handover_id}` — read a handover and linked ticket IDs
- `PATCH /organizations/{organization_id}/handovers/{handover_id}` — edit its summary (author or manager under RLS)
- `POST /organizations/{organization_id}/handovers/{handover_id}/tickets` — attach tickets from the same organization
- `GET /organizations/{organization_id}/invitations` — list pending invitations (owner/manager)
- `POST /organizations/{organization_id}/invitations` — create a hashed, expiring invitation (raw token returned once)
- `DELETE /organizations/{organization_id}/invitations/{invitation_id}` — revoke a pending invitation
- `POST /invitations/redeem` — atomically redeem an invitation for the signed-in email

Protected endpoints require `Authorization: Bearer <supabase-access-token>`.
Membership is checked for every organization-scoped endpoint.
Comments, activity, handovers, and invitations require `SUPABASE_MEMBERSHIP_SCHEMA=current`
because those tables do not exist in the recovered legacy schema.
The API does not send invitation email; the manager must share the one-time token
through the product's authorized communication flow.

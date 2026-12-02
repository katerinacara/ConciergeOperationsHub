# Concierge Operations Hub

Hotel operations workspace for tracking guest requests, assigning work, recording shift handovers, and managing hotel teams.

## Architecture

- `src/` — Next.js frontend
- `backend/` — FastAPI API; validates Supabase sessions and checks organization membership
- `supabase/migrations/` — local development schema and row-level security policies

The frontend and API use the same Supabase project. Organization data is queried with the signed-in user's access token so database row-level security remains active.

## Run locally (Windows PowerShell)

Requirements: Node.js 20.9 or newer, Python 3.11 or newer, and Docker Desktop running with Linux containers enabled.

Install frontend dependencies and start the local Supabase stack:

```powershell
npx --yes pnpm@12.15.0 install
npx supabase start
npx supabase status -o env
```

Copy the `API_URL` and `ANON_KEY` values from the status output. Use the local API URL and anon key in both environment files; never use a service-role key.

```powershell
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_URL` to the local `API_URL`. Set `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_ANON_KEY` to the local `ANON_KEY`.

Create the Python environment and install API dependencies:

```powershell
py -3.11 -m venv backend/.venv
backend/.venv/Scripts/python -m pip install -r backend/requirements.txt
```

Run the API and frontend in separate terminals from the repository root:

```powershell
backend/.venv/Scripts/python -m uvicorn app.main:app --app-dir backend --env-file backend/.env --reload --port 8000
```

```powershell
npx --yes pnpm@12.15.0 dev
```

Open the frontend at [http://localhost:3000](http://localhost:3000). The API health check is at [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health), and interactive API docs are at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

## Current workflows

- Supabase sign-up, login, and sign-out
- Hotel creation and organization-scoped dashboards
- Ticket creation, filtering, details, status changes, assignments, comments, and activity history
- Shift handovers with linked tickets
- Team membership, departments, and expiring invitations

The local Supabase migrations create the current schema. The linked hosted project still has a legacy schema; reconcile its schema and migration history before applying migrations to it. See [the Supabase notes](supabase/README.md) and [the FastAPI guide](backend/README.md).

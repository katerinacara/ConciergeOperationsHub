# Local Supabase schema

These migrations define the new local development schema used by FastAPI when
`SUPABASE_MEMBERSHIP_SCHEMA=current`.
The audit migration records ticket creation, status/assignment changes, and
comments in the append-only `ticket_activity` table within the same database
transaction as each operation.

Apply them only to a disposable local Supabase instance with `npx supabase db reset`.
They must not be pushed to the linked hosted project: that project
contains the older legacy schema and has a different migration history.

The legacy RPC patch based on `profiles` and `organizations.slug` is retained
under `supabase/legacy/`, outside the CLI migration directory. Migration
`20261203090000_allow_multiple_organizations.sql` is the current-schema version:
it creates the organization and owner membership atomically without limiting
each user to one organization.

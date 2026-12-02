# Local Supabase schema

These migrations define the new local development schema used by FastAPI when
`SUPABASE_MEMBERSHIP_SCHEMA=current`.
The audit migration records ticket creation, status/assignment changes, and
comments in the append-only `ticket_activity` table within the same database
transaction as each operation.

Apply them only to a disposable local Supabase instance with `npx supabase db reset`.
They must not be pushed to the linked hosted project: that project
contains the older legacy schema and has a different migration history.

The legacy multi-organization migration is retained under `supabase/legacy/`,
outside the CLI migration directory. It targets the recovered legacy `profiles`
and `organizations.slug` columns, which are not part of this local schema.

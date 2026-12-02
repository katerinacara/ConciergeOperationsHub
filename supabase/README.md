# Local Supabase schema

These migrations define the new local development schema used by FastAPI when
`SUPABASE_MEMBERSHIP_SCHEMA=current`.
The audit migration records ticket creation, status/assignment changes, and
comments in the append-only `ticket_activity` table within the same database
transaction as each operation.

Apply pending migrations to the local database with `npx supabase db push`.
That command targets the local stack by default and preserves its existing data;
do not add `--remote`. These migrations must not be pushed to the linked hosted
project, which contains the older legacy schema and a different migration history.

Membership deactivation is owner-only and guarded in the database so an
organization cannot lose its last active owner.
When a previously inactive member accepts a new invitation, their role is set
to the role in that invitation; active members keep their existing role.

The legacy RPC patch based on `profiles` and `organizations.slug` is retained
under `supabase/legacy/`, outside the CLI migration directory. Migration
`20261203090000_allow_multiple_organizations.sql` is the current-schema version:
it creates the organization and owner membership atomically without limiting
each user to one organization.

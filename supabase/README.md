# Local Supabase schema

These migrations define the new local development schema used by FastAPI when
`SUPABASE_MEMBERSHIP_SCHEMA=current`.

Apply them only to a disposable local Supabase instance with `npx supabase db reset`.
They must not be pushed to the linked hosted project: that project
contains the older legacy schema and has a different migration history.

The legacy multi-organization migration is intentionally not included here.
It targets the recovered legacy `profiles` and `organizations.slug` columns,
which are not present in the new local core schema.

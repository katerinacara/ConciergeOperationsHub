-- The recovered hosted onboarding RPC was blocking users who already had an
-- active membership. Membership uniqueness is scoped to an organization, so
-- a user can safely own/join multiple hotels without duplicate memberships.
create or replace function public.create_organization_for_current_user(
  p_organization_name text,
  p_organization_slug text,
  p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  created_organization_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_organization_name is null
    or length(trim(p_organization_name)) not between 1 and 120
    or p_display_name is null
    or length(trim(p_display_name)) not between 1 and 120
    or p_organization_slug is null
    or length(trim(p_organization_slug)) not between 1 and 120
    or trim(p_organization_slug) !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  then
    raise exception 'Invalid organization details' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(current_user_id::text, 0)
  );

  insert into public.profiles (id, display_name)
  values (current_user_id, trim(p_display_name))
  on conflict (id) do update set display_name = excluded.display_name;

  insert into public.organizations (name, slug)
  values (trim(p_organization_name), trim(p_organization_slug))
  returning id into created_organization_id;

  insert into public.memberships (organization_id, user_id, role)
  values (created_organization_id, current_user_id, 'OWNER');

  return created_organization_id;
end;
$$;

revoke all on function public.create_organization_for_current_user(text, text, text) from public;
grant execute on function public.create_organization_for_current_user(text, text, text) to authenticated;

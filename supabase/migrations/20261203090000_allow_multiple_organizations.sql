-- Keep organization creation tenant-scoped while allowing a user to own or
-- join more than one organization. Membership uniqueness is per organization.
create or replace function public.create_organization(organization_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_organization_id uuid;
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if length(trim(organization_name)) not between 1 and 120 then
    raise exception 'Invalid organization name' using errcode = '22023';
  end if;

  insert into public.organizations(name)
  values (trim(organization_name))
  returning id into new_organization_id;

  insert into public.memberships(organization_id, user_id, role)
  values (new_organization_id, current_user_id, 'OWNER');

  return new_organization_id;
end;
$$;

revoke all on function public.create_organization(text) from public;
grant execute on function public.create_organization(text) to authenticated;

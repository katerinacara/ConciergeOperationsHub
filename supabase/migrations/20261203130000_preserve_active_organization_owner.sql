create or replace function private.prevent_last_active_owner_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  other_active_owners integer;
begin
  if old.role = 'OWNER'::public.organization_role
    and old.is_active
    and (new.role is distinct from 'OWNER'::public.organization_role or not new.is_active)
  then
    perform 1
    from public.organizations as o
    where o.id = old.organization_id
    for update;

    select count(*) into other_active_owners
    from public.memberships as m
    where m.organization_id = old.organization_id
      and m.id <> old.id
      and m.role = 'OWNER'::public.organization_role
      and m.is_active;

    if other_active_owners = 0 then
      raise exception using
        errcode = '23514',
        message = 'An organization must retain at least one active owner';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.prevent_last_active_owner_removal() from public, anon, authenticated;

create trigger memberships_preserve_active_owner
  before update of role, is_active on public.memberships
  for each row execute function private.prevent_last_active_owner_removal();

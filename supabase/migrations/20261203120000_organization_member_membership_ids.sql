drop function public.list_organization_members(uuid);

create function public.list_organization_members(target_organization_id uuid)
returns table (
  membership_id uuid,
  user_id uuid,
  role public.organization_role,
  email text,
  display_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id,
    m.user_id,
    m.role,
    u.email,
    coalesce(
      nullif(pg_catalog.btrim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(pg_catalog.btrim(u.raw_user_meta_data ->> 'full_name'), '')
    )
  from public.memberships as m
  join auth.users as u on u.id = m.user_id
  where m.organization_id = target_organization_id
    and m.is_active
    and public.is_active_member(target_organization_id)
  order by m.created_at asc;
$$;

revoke all on function public.list_organization_members(uuid) from public, anon;
grant execute on function public.list_organization_members(uuid) to authenticated;

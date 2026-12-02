create or replace function public.redeem_organization_invite(invite_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.invitations%rowtype;
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;

  select * into invite
  from public.invitations as i
  where i.token_hash = invite_token_hash
    and i.accepted_at is null
    and i.expires_at > now()
  for update;

  if not found then raise exception 'Invitation is invalid or expired'; end if;
  if lower(invite.email) <> lower(coalesce((select u.email from auth.users as u where u.id = current_user_id), '')) then
    raise exception 'Invitation email does not match authenticated user';
  end if;

  insert into public.memberships (organization_id, user_id, role, is_active)
    values (invite.organization_id, current_user_id, invite.role, true)
    on conflict (organization_id, user_id) do update
      set is_active = true, role = excluded.role
      where public.memberships.is_active = false;

  update public.invitations set accepted_at = now() where id = invite.id;
  return invite.organization_id;
end;
$$;

revoke all on function public.redeem_organization_invite(text) from public, anon;
grant execute on function public.redeem_organization_invite(text) to authenticated;

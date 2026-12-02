-- Organization creation is atomic: the caller becomes the first OWNER.
create function public.create_organization(organization_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_organization_id uuid;
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if length(trim(organization_name)) not between 1 and 120 then raise exception 'Invalid organization name'; end if;
  insert into public.organizations(name) values (trim(organization_name)) returning id into new_organization_id;
  insert into public.memberships(organization_id, user_id, role) values (new_organization_id, current_user_id, 'OWNER');
  return new_organization_id;
end;
$$;
revoke all on function public.create_organization(text) from public;
grant execute on function public.create_organization(text) to authenticated;

-- Invite acceptance can restore an inactive membership, but never silently
-- change the role of an already-active member.
create or replace function public.redeem_organization_invite(invite_token_hash text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  invite public.invitations%rowtype;
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  select * into invite from public.invitations i
    where i.token_hash = invite_token_hash and i.accepted_at is null and i.expires_at > now()
    for update;
  if not found then raise exception 'Invitation is invalid or expired'; end if;
  if lower(invite.email) <> lower(coalesce((select u.email from auth.users u where u.id = current_user_id), '')) then
    raise exception 'Invitation email does not match authenticated user';
  end if;
  insert into public.memberships(organization_id, user_id, role, is_active)
    values (invite.organization_id, current_user_id, invite.role, true)
    on conflict (organization_id, user_id) do update set is_active = true
      where public.memberships.is_active = false;
  update public.invitations set accepted_at = now() where id = invite.id;
  return invite.organization_id;
end;
$$;

-- Activity is an append-only audit trail.
revoke update, delete on public.ticket_activity from authenticated;
drop policy if exists activity_create_member on public.ticket_activity;
create policy activity_create_member on public.ticket_activity for insert to authenticated
  with check (public.is_active_member(organization_id)
    and actor_membership_id is not distinct from
      (select m.id from public.memberships m where m.organization_id = ticket_activity.organization_id
        and m.user_id = (select auth.uid()) and m.is_active));

-- Memberships can be provisioned only through owner administration or the
-- invite redemption function. Owners cannot change the organization or user id.
revoke insert (organization_id, user_id, role, is_active), update (role, is_active), delete
  on public.memberships from authenticated;
grant update (role, is_active) on public.memberships to authenticated;

create or replace function public.protect_membership_identity()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.organization_id <> old.organization_id or new.user_id <> old.user_id then
    raise exception 'Membership identity is immutable';
  end if;
  return new;
end;
$$;
create trigger memberships_identity_immutable
  before update on public.memberships for each row execute function public.protect_membership_identity();

-- Only an existing OWNER can alter membership roles. Ownership transfer must
-- be explicit: grant the new owner role before demoting the current owner.
drop policy if exists memberships_update_owner on public.memberships;
create policy memberships_update_owner on public.memberships for update to authenticated
  using (public.has_organization_role(organization_id, array['OWNER']::public.organization_role[]))
  with check (public.has_organization_role(organization_id, array['OWNER']::public.organization_role[]));


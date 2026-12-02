create extension if not exists pgcrypto;

create type public.organization_role as enum ('OWNER', 'MANAGER', 'STAFF');
create type public.ticket_status as enum ('NEW', 'OPEN', 'IN_PROGRESS', 'WAITING', 'COMPLETED', 'CANCELLED');
create type public.ticket_priority as enum ('LOW', 'NORMAL', 'HIGH', 'URGENT');
create type public.ticket_source as enum ('MANUAL', 'PHONE', 'EMAIL', 'WHATSAPP', 'OTHER');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.organization_role not null default 'STAFF',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id), unique (organization_id, id)
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, id), unique (organization_id, name)
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid,
  assigned_membership_id uuid,
  created_by_membership_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 200),
  description text not null default '' check (length(description) <= 10000),
  status public.ticket_status not null default 'NEW',
  priority public.ticket_priority not null default 'NORMAL',
  source public.ticket_source not null default 'MANUAL',
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, department_id) references public.departments(organization_id, id),
  foreign key (organization_id, assigned_membership_id) references public.memberships(organization_id, id),
  foreign key (organization_id, created_by_membership_id) references public.memberships(organization_id, id)
);

create table public.ticket_comments (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null,
  ticket_id uuid not null, author_membership_id uuid not null,
  body text not null check (length(trim(body)) between 1 and 10000),
  created_at timestamptz not null default now(),
  foreign key (organization_id, ticket_id) references public.tickets(organization_id, id) on delete cascade,
  foreign key (organization_id, author_membership_id) references public.memberships(organization_id, id)
);

create table public.ticket_activity (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null,
  ticket_id uuid not null, actor_membership_id uuid,
  event_type text not null check (length(trim(event_type)) between 1 and 80),
  details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
  foreign key (organization_id, ticket_id) references public.tickets(organization_id, id) on delete cascade,
  foreign key (organization_id, actor_membership_id) references public.memberships(organization_id, id)
);

create table public.shift_handovers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  author_membership_id uuid not null,
  summary text not null check (length(trim(summary)) between 1 and 10000),
  created_at timestamptz not null default now(), unique (organization_id, id),
  foreign key (organization_id, author_membership_id) references public.memberships(organization_id, id)
);

create table public.shift_handover_tickets (
  organization_id uuid not null, handover_id uuid not null, ticket_id uuid not null,
  primary key (handover_id, ticket_id),
  foreign key (organization_id, handover_id) references public.shift_handovers(organization_id, id) on delete cascade,
  foreign key (organization_id, ticket_id) references public.tickets(organization_id, id) on delete cascade
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (length(trim(email)) between 3 and 320),
  role public.organization_role not null check (role <> 'OWNER'),
  token_hash text not null unique, expires_at timestamptz not null,
  invited_by_membership_id uuid not null, accepted_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (organization_id, invited_by_membership_id) references public.memberships(organization_id, id),
  check (expires_at > created_at and expires_at <= created_at + interval '30 days'),
  check (expires_at >= created_at + interval '1 day')
);

create index memberships_user_active_idx on public.memberships(user_id, organization_id) where is_active;
create index departments_org_active_idx on public.departments(organization_id) where is_active;
create index tickets_org_status_idx on public.tickets(organization_id, status, updated_at desc);
create index tickets_org_assignee_idx on public.tickets(organization_id, assigned_membership_id);
create index ticket_comments_ticket_idx on public.ticket_comments(organization_id, ticket_id, created_at);
create index ticket_activity_ticket_idx on public.ticket_activity(organization_id, ticket_id, created_at);
create index shift_handovers_org_created_idx on public.shift_handovers(organization_id, created_at desc);
create index invitations_org_email_idx on public.invitations(organization_id, lower(email)) where accepted_at is null;

create function public.is_active_member(target_organization_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.organization_id = target_organization_id and m.user_id = (select auth.uid()) and m.is_active);
$$;

create function public.has_organization_role(target_organization_id uuid, allowed_roles public.organization_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.organization_id = target_organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role = any(allowed_roles));
$$;

create function public.redeem_organization_invite(invite_token_hash text)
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
  insert into public.memberships (organization_id, user_id, role)
    values (invite.organization_id, current_user_id, invite.role)
    on conflict (organization_id, user_id) do nothing;
  update public.invitations set accepted_at = now() where id = invite.id;
  return invite.organization_id;
end;
$$;

revoke all on function public.is_active_member(uuid) from public;
revoke all on function public.has_organization_role(uuid, public.organization_role[]) from public;
grant execute on function public.is_active_member(uuid) to authenticated;
grant execute on function public.has_organization_role(uuid, public.organization_role[]) to authenticated;
revoke all on function public.redeem_organization_invite(text) from public;
grant execute on function public.redeem_organization_invite(text) to authenticated;

alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.departments enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_comments enable row level security;
alter table public.ticket_activity enable row level security;
alter table public.shift_handovers enable row level security;
alter table public.shift_handover_tickets enable row level security;
alter table public.invitations enable row level security;

create policy organizations_read_member on public.organizations for select to authenticated using (public.is_active_member(id));
create policy organizations_update_admin on public.organizations for update to authenticated using (public.has_organization_role(id, array['OWNER','MANAGER']::public.organization_role[])) with check (public.has_organization_role(id, array['OWNER','MANAGER']::public.organization_role[]));
create policy memberships_read_member on public.memberships for select to authenticated using (public.is_active_member(organization_id));
create policy memberships_create_owner on public.memberships for insert to authenticated with check (public.has_organization_role(organization_id, array['OWNER']::public.organization_role[]));
create policy memberships_update_owner on public.memberships for update to authenticated using (public.has_organization_role(organization_id, array['OWNER']::public.organization_role[])) with check (public.has_organization_role(organization_id, array['OWNER']::public.organization_role[]));
create policy memberships_delete_owner on public.memberships for delete to authenticated using (public.has_organization_role(organization_id, array['OWNER']::public.organization_role[]));
create policy departments_read_member on public.departments for select to authenticated using (public.is_active_member(organization_id));
create policy departments_manage_admin on public.departments for all to authenticated using (public.has_organization_role(organization_id, array['OWNER','MANAGER']::public.organization_role[])) with check (public.has_organization_role(organization_id, array['OWNER','MANAGER']::public.organization_role[]));
create policy tickets_read_member on public.tickets for select to authenticated using (public.is_active_member(organization_id));
create policy tickets_create_member on public.tickets for insert to authenticated with check (public.is_active_member(organization_id) and exists (select 1 from public.memberships m where m.id = created_by_membership_id and m.organization_id = tickets.organization_id and m.user_id = (select auth.uid()) and m.is_active));
create policy tickets_update_member on public.tickets for update to authenticated using (public.is_active_member(organization_id)) with check (public.is_active_member(organization_id) and exists (select 1 from public.memberships m where m.id = created_by_membership_id and m.organization_id = tickets.organization_id) and (assigned_membership_id is null or exists (select 1 from public.memberships m where m.id = assigned_membership_id and m.organization_id = tickets.organization_id and m.is_active)) and (department_id is null or exists (select 1 from public.departments d where d.id = department_id and d.organization_id = tickets.organization_id and d.is_active)));
create policy tickets_delete_admin on public.tickets for delete to authenticated using (public.has_organization_role(organization_id, array['OWNER','MANAGER']::public.organization_role[]));
create policy comments_read_member on public.ticket_comments for select to authenticated using (public.is_active_member(organization_id));
create policy comments_create_member on public.ticket_comments for insert to authenticated with check (public.is_active_member(organization_id) and exists (select 1 from public.memberships m where m.id = author_membership_id and m.organization_id = ticket_comments.organization_id and m.user_id = (select auth.uid()) and m.is_active));
create policy activity_read_member on public.ticket_activity for select to authenticated using (public.is_active_member(organization_id));
create policy activity_create_member on public.ticket_activity for insert to authenticated with check (public.is_active_member(organization_id) and actor_membership_id is not distinct from (select m.id from public.memberships m where m.organization_id = ticket_activity.organization_id and m.user_id = (select auth.uid()) and m.is_active));
create policy handovers_read_member on public.shift_handovers for select to authenticated using (public.is_active_member(organization_id));
create policy handovers_create_member on public.shift_handovers for insert to authenticated with check (public.is_active_member(organization_id) and exists (select 1 from public.memberships m where m.id = author_membership_id and m.organization_id = shift_handovers.organization_id and m.user_id = (select auth.uid()) and m.is_active));
create policy handovers_update_author_or_admin on public.shift_handovers for update to authenticated using (public.has_organization_role(organization_id, array['OWNER','MANAGER']::public.organization_role[]) or exists (select 1 from public.memberships m where m.id = author_membership_id and m.user_id = (select auth.uid()) and m.is_active)) with check (public.is_active_member(organization_id));
create policy handover_tickets_read_member on public.shift_handover_tickets for select to authenticated using (public.is_active_member(organization_id));
create policy handover_tickets_create_member on public.shift_handover_tickets for insert to authenticated with check (public.is_active_member(organization_id));
create policy handover_tickets_delete_member on public.shift_handover_tickets for delete to authenticated using (public.is_active_member(organization_id));
create policy invitations_read_admin on public.invitations for select to authenticated using (public.has_organization_role(organization_id, array['OWNER','MANAGER']::public.organization_role[]));
create policy invitations_create_admin on public.invitations for insert to authenticated with check (public.has_organization_role(organization_id, array['OWNER','MANAGER']::public.organization_role[]) and (role <> 'MANAGER' or public.has_organization_role(organization_id, array['OWNER']::public.organization_role[])));
create policy invitations_revoke_admin on public.invitations for delete to authenticated using (public.has_organization_role(organization_id, array['OWNER','MANAGER']::public.organization_role[]));

revoke all on all tables in schema public from anon, authenticated;
grant select on public.organizations, public.memberships, public.departments, public.tickets, public.ticket_comments, public.ticket_activity, public.shift_handovers, public.shift_handover_tickets, public.invitations to authenticated;
grant update (name) on public.organizations to authenticated;
grant insert (organization_id, user_id, role, is_active), update (role, is_active), delete on public.memberships to authenticated;
grant insert (organization_id, name, is_active), update (name, is_active), delete on public.departments to authenticated;
grant insert (organization_id, department_id, assigned_membership_id, created_by_membership_id, title, description, status, priority, source, due_at), update (department_id, assigned_membership_id, title, description, status, priority, source, due_at, updated_at), delete on public.tickets to authenticated;
grant insert (organization_id, ticket_id, author_membership_id, body) on public.ticket_comments to authenticated;
grant insert (organization_id, ticket_id, actor_membership_id, event_type, details) on public.ticket_activity to authenticated;
grant insert (organization_id, author_membership_id, summary), update (summary) on public.shift_handovers to authenticated;
grant insert (organization_id, handover_id, ticket_id), delete on public.shift_handover_tickets to authenticated;
grant insert (organization_id, email, role, token_hash, expires_at, invited_by_membership_id), delete on public.invitations to authenticated;

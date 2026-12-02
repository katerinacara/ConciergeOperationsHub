create schema if not exists private;

create or replace function private.record_ticket_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
begin
  if tg_op = 'INSERT' then
    actor_id := new.created_by_membership_id;
    insert into public.ticket_activity (
      organization_id, ticket_id, actor_membership_id, event_type, details
    ) values (
      new.organization_id,
      new.id,
      actor_id,
      'TICKET_CREATED',
      pg_catalog.jsonb_build_object('status', new.status)
    );
    return new;
  end if;

  select m.id into actor_id
  from public.memberships as m
  where m.organization_id = new.organization_id
    and m.user_id = (select auth.uid())
    and m.is_active
  limit 1;

  if new.status is distinct from old.status then
    insert into public.ticket_activity (
      organization_id, ticket_id, actor_membership_id, event_type, details
    ) values (
      new.organization_id,
      new.id,
      actor_id,
      'STATUS_CHANGED',
      pg_catalog.jsonb_build_object('from', old.status, 'to', new.status)
    );
  end if;

  if new.assigned_membership_id is distinct from old.assigned_membership_id
    or new.department_id is distinct from old.department_id
  then
    insert into public.ticket_activity (
      organization_id, ticket_id, actor_membership_id, event_type, details
    ) values (
      new.organization_id,
      new.id,
      actor_id,
      'ASSIGNMENT_CHANGED',
      pg_catalog.jsonb_build_object(
        'assigned_membership_id', new.assigned_membership_id,
        'department_id', new.department_id
      )
    );
  end if;

  return new;
end;
$$;

create or replace function private.record_ticket_comment_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ticket_activity (
    organization_id, ticket_id, actor_membership_id, event_type, details
  ) values (
    new.organization_id,
    new.ticket_id,
    new.author_membership_id,
    'COMMENT_ADDED',
    pg_catalog.jsonb_build_object('comment_id', new.id)
  );
  return new;
end;
$$;

revoke all on function private.record_ticket_activity() from public, anon;
revoke all on function private.record_ticket_comment_activity() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.record_ticket_activity() to authenticated;
grant execute on function private.record_ticket_comment_activity() to authenticated;

create trigger tickets_record_activity
  after insert or update on public.tickets
  for each row execute function private.record_ticket_activity();

create trigger ticket_comments_record_activity
  after insert on public.ticket_comments
  for each row execute function private.record_ticket_comment_activity();

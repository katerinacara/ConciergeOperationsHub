alter table public.tickets
  add column category text,
  add constraint tickets_category_length_check
    check (category is null or length(trim(category)) between 1 and 80);

grant insert (category), update (category) on public.tickets to authenticated;

create index tickets_org_category_idx
  on public.tickets(organization_id, category, updated_at desc)
  where category is not null;

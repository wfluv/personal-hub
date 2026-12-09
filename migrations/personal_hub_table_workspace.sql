begin;
create table public.personal_hub_table_workspace (
  user_id uuid primary key,
  payload jsonb not null default '{}'::jsonb,
  revision bigint not null default 1 check (revision between 1 and 9007199254740991),
  constraint personal_hub_table_payload_shape check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 2000000)
);
alter table public.personal_hub_table_workspace enable row level security;
revoke all on public.personal_hub_table_workspace from public, anon, authenticated;
grant select,insert,update on public.personal_hub_table_workspace to authenticated;
create policy personal_hub_table_read on public.personal_hub_table_workspace for select to authenticated
  using (user_id = (select auth.uid()));
create policy personal_hub_table_insert on public.personal_hub_table_workspace for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy personal_hub_table_update on public.personal_hub_table_workspace for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
commit;

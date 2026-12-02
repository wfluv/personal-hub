create table public.personal_hub_nutrition (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null,
  workspace jsonb not null check (jsonb_typeof(workspace) = 'object')
);

alter table public.personal_hub_nutrition enable row level security;
revoke all on public.personal_hub_nutrition from public, anon, authenticated;
grant select, insert, update on public.personal_hub_nutrition to authenticated;

create policy "Read own Nutrition" on public.personal_hub_nutrition
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Insert own Nutrition" on public.personal_hub_nutrition
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Update own Nutrition" on public.personal_hub_nutrition
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nutrition-photos', 'nutrition-photos', false, 524288, array['image/jpeg']);

create policy "Read own Nutrition photos" on storage.objects
  for select to authenticated using (
    bucket_id = 'nutrition-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "Upload own Nutrition photos" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'nutrition-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "Delete own Nutrition photos" on storage.objects
  for delete to authenticated using (
    bucket_id = 'nutrition-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Extend existing collection without changing rows or policies.
alter table public.personal_hub_records drop constraint personal_hub_records_collection_check, add constraint personal_hub_records_collection_check check (collection in ('work_shifts','salary_payments','debts','finances','food_body'));

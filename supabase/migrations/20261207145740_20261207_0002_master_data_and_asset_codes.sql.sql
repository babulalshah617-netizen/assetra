/*
# Complete AVRON 360 master-data administration

1. Changes
- Adds authorized authenticated CRUD policies for facilities, departments, and asset categories.
- Adds a database-owned asset code generator so browsers cannot choose asset identifiers.

2. Security
- Master-data mutations require the server-side `locations.manage` or `assets.manage` permission.
- Asset identifiers are generated in the database from the category code and an immutable UUID suffix.
- Existing RLS remains enabled and no anonymous table access is added.
*/

create or replace function public.generate_asset_code()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  v_category_code text;
begin
  select code into v_category_code from public.asset_categories where id = new.category_id;
  new.asset_code := 'AVR-' || coalesce(v_category_code, 'GEN') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  return new;
end;
$$;

drop trigger if exists assets_generate_code on public.assets;
create trigger assets_generate_code before insert on public.assets for each row execute procedure public.generate_asset_code();

revoke insert, update, delete on public.facilities, public.departments, public.asset_categories from authenticated;
grant insert, update, delete on public.facilities, public.departments, public.asset_categories to authenticated;

drop policy if exists facilities_insert_manage on public.facilities;
create policy facilities_insert_manage on public.facilities for insert to authenticated with check (public.has_permission('locations.manage'));
drop policy if exists facilities_update_manage on public.facilities;
create policy facilities_update_manage on public.facilities for update to authenticated using (public.has_permission('locations.manage')) with check (public.has_permission('locations.manage'));
drop policy if exists facilities_delete_manage on public.facilities;
create policy facilities_delete_manage on public.facilities for delete to authenticated using (public.has_permission('locations.manage'));
drop policy if exists departments_insert_manage on public.departments;
create policy departments_insert_manage on public.departments for insert to authenticated with check (public.has_permission('locations.manage'));
drop policy if exists departments_update_manage on public.departments;
create policy departments_update_manage on public.departments for update to authenticated using (public.has_permission('locations.manage')) with check (public.has_permission('locations.manage'));
drop policy if exists departments_delete_manage on public.departments;
create policy departments_delete_manage on public.departments for delete to authenticated using (public.has_permission('locations.manage'));
drop policy if exists categories_insert_manage on public.asset_categories;
create policy categories_insert_manage on public.asset_categories for insert to authenticated with check (public.has_permission('assets.manage'));
drop policy if exists categories_update_manage on public.asset_categories;
create policy categories_update_manage on public.asset_categories for update to authenticated using (public.has_permission('assets.manage')) with check (public.has_permission('assets.manage'));
drop policy if exists categories_delete_manage on public.asset_categories;
create policy categories_delete_manage on public.asset_categories for delete to authenticated using (public.has_permission('assets.manage'));

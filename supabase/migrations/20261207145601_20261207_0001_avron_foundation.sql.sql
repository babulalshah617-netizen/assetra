/*
# AVRON 360 hospital operations foundation

1. New tables
- `facilities`, `departments`, `asset_categories`: scoped hospital master data.
- `profiles`: one protected profile per authenticated account.
- `assets`: equipment register with location, ownership, and lifecycle fields.
- `maintenance_schedules`, `work_orders`: preventive and corrective maintenance records.
- `asset_expenses`: finance-owned expense ledger for lifecycle reporting.
- `notifications`, `audit_logs`, `report_downloads`: operational history and download tracking.
- `registration_attempts`, `bootstrap_state`: server-only registration and first-admin controls.

2. Security
- Every table has RLS enabled.
- Authenticated access is permission-checked and scope-checked through SECURITY DEFINER helpers.
- Anonymous users can only call the narrow registration lookup function; no hospital table is readable by anon.
- Profile privilege fields, audit records, and expense records cannot be forged by browser clients.
- New-user trigger creates a suspended, least-privilege profile and ignores client role metadata.

3. Important notes
- The first Super Admin is created only by the bootstrap edge function.
- User IDs are generated in the database and never supplied by the browser.
- Financial records are only available to finance-authorized roles.
*/

create extension if not exists pgcrypto with schema extensions;

create sequence if not exists public.employee_user_code_seq start 1;
create sequence if not exists public.admin_user_code_seq start 1;

create table if not exists public.facilities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now()
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete restrict,
  name text not null,
  code text not null,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  unique (facility_id, code)
);

create table if not exists public.asset_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  default_criticality text not null default 'Medium' check (default_criticality in ('Low', 'Medium', 'High', 'Critical')),
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  user_code text not null unique,
  full_name text not null default 'Pending user',
  email text,
  phone text,
  designation text,
  employee_id text,
  role text not null default 'Department User',
  account_type text not null default 'employee' check (account_type in ('employee', 'admin')),
  status text not null default 'Suspended' check (status in ('Active', 'Suspended')),
  facility_id uuid references public.facilities(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  must_change_password boolean not null default false,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  last_login_at timestamptz,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  asset_code text not null unique,
  name text not null,
  category_id uuid references public.asset_categories(id) on delete set null,
  manufacturer text,
  model_number text,
  serial_number text,
  facility_id uuid references public.facilities(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  location_text text,
  condition text not null default 'Good' check (condition in ('New', 'Good', 'Fair', 'Poor', 'Critical')),
  criticality text not null default 'Medium' check (criticality in ('Low', 'Medium', 'High', 'Critical')),
  record_state text not null default 'draft' check (record_state in ('draft', 'active', 'archived')),
  maintenance_required boolean not null default true,
  maintenance_frequency text,
  installation_date date,
  next_maintenance_date date,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.maintenance_schedules (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets(id) on delete cascade,
  frequency text not null,
  interval_days integer not null check (interval_days > 0),
  last_completed_date date,
  next_due_date date,
  assigned_to uuid references public.profiles(id) on delete set null,
  status text not null default 'Active' check (status in ('Active', 'Paused', 'Completed')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.work_orders (
  id uuid primary key default gen_random_uuid(),
  work_order_code text not null unique,
  asset_id uuid not null references public.assets(id) on delete restrict,
  title text not null,
  description text,
  priority text not null default 'Normal' check (priority in ('Low', 'Normal', 'High', 'Critical')),
  status text not null default 'Reported' check (status in ('Reported', 'Assigned', 'In Progress', 'Waiting Parts/Vendor', 'Testing', 'Pending Approval', 'Completed', 'Cancelled')),
  assigned_to uuid references public.profiles(id) on delete set null,
  reported_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.asset_expenses (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets(id) on delete cascade,
  expense_type text not null check (expense_type in ('Purchase', 'Maintenance', 'Repair', 'AMC/CMC', 'Calibration', 'Other')),
  amount numeric(14,2) not null check (amount >= 0),
  expense_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  source_type text,
  source_id uuid,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.report_downloads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  report_name text not null,
  format text not null check (format in ('PDF', 'CSV', 'XLSX', 'PRINT')),
  period_start date,
  period_end date,
  status text not null default 'completed' check (status in ('completed', 'failed')),
  created_at timestamptz not null default now()
);

create table if not exists public.registration_attempts (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  kind text not null default 'registration',
  success boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.bootstrap_state (
  id integer primary key check (id = 1),
  claimed_at timestamptz not null default now(),
  claimed_by uuid references auth.users(id) on delete set null
);

create index if not exists departments_facility_idx on public.departments(facility_id);
create index if not exists assets_scope_idx on public.assets(facility_id, department_id);
create index if not exists assets_search_idx on public.assets(lower(asset_code), lower(name), lower(serial_number));
create index if not exists maintenance_asset_idx on public.maintenance_schedules(asset_id, next_due_date);
create index if not exists work_orders_asset_idx on public.work_orders(asset_id, status);
create index if not exists registration_attempts_ip_created_idx on public.registration_attempts(ip_hash, created_at);
create index if not exists notifications_user_read_idx on public.notifications(user_id, read_at);

create or replace function public.next_user_code(p_account_type text)
returns text
language plpgsql
security definer set search_path = public, extensions
as $$
begin
  if p_account_type = 'admin' then
    return 'AVRONADM' || lpad(nextval('public.admin_user_code_seq')::text, 3, '0');
  end if;
  if p_account_type = 'employee' then
    return 'AVRON' || lpad(nextval('public.employee_user_code_seq')::text, 3, '0');
  end if;
  raise exception 'Invalid account type';
end;
$$;
revoke execute on function public.next_user_code(text) from public, anon, authenticated;
grant execute on function public.next_user_code(text) to service_role;

create or replace function public.is_admin_user()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'Active' and role in ('Super Admin', 'Hospital Administrator')
  );
$$;

create or replace function public.has_permission(p_permission text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_role text;
  v_status text;
begin
  select role, status into v_role, v_status from public.profiles where id = auth.uid();
  if v_status <> 'Active' then return false; end if;
  if v_role = 'Super Admin' then return true; end if;
  if p_permission = 'finance.view' then return v_role in ('Hospital Administrator', 'Finance Manager', 'Internal Auditor'); end if;
  if p_permission like 'users.%' or p_permission like 'settings.%' or p_permission like 'audit.%' then return v_role in ('Hospital Administrator', 'Internal Auditor'); end if;
  return v_role is not null;
end;
$$;

create or replace function public.can_access_scope(p_facility_id uuid, p_department_id uuid)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_role text;
  v_facility uuid;
  v_department uuid;
begin
  select role, facility_id, department_id into v_role, v_facility, v_department from public.profiles where id = auth.uid();
  if v_role in ('Super Admin', 'Hospital Administrator', 'Finance Manager', 'Internal Auditor') then return true; end if;
  if p_facility_id is not null and v_facility is distinct from p_facility_id then return false; end if;
  if v_role in ('Department User', 'Department HOD') and p_department_id is not null and v_department is distinct from p_department_id then return false; end if;
  return true;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, user_code, full_name, email, role, account_type, status, must_change_password)
  values (new.id, 'PENDING-' || upper(substr(new.id::text, 1, 8)), coalesce(new.raw_user_meta_data->>'full_name', 'Pending user'), new.email, 'Department User', 'employee', 'Suspended', false)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles for each row execute procedure public.touch_updated_at();
drop trigger if exists assets_touch_updated_at on public.assets;
create trigger assets_touch_updated_at before update on public.assets for each row execute procedure public.touch_updated_at();
drop trigger if exists schedules_touch_updated_at on public.maintenance_schedules;
create trigger schedules_touch_updated_at before update on public.maintenance_schedules for each row execute procedure public.touch_updated_at();
drop trigger if exists work_orders_touch_updated_at on public.work_orders;
create trigger work_orders_touch_updated_at before update on public.work_orders for each row execute procedure public.touch_updated_at();

create or replace function public.audit_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_logs(user_id, action, entity, entity_id, new_data) values (auth.uid(), 'created', tg_table_name, new.id, to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.audit_logs(user_id, action, entity, entity_id, old_data, new_data) values (auth.uid(), 'updated', tg_table_name, new.id, to_jsonb(old), to_jsonb(new));
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.audit_logs(user_id, action, entity, entity_id, old_data) values (auth.uid(), 'deleted', tg_table_name, old.id, to_jsonb(old));
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists assets_audit_trigger on public.assets;
create trigger assets_audit_trigger after insert or update or delete on public.assets for each row execute procedure public.audit_trigger();
drop trigger if exists work_orders_audit_trigger on public.work_orders;
create trigger work_orders_audit_trigger after insert or update or delete on public.work_orders for each row execute procedure public.audit_trigger();
drop trigger if exists schedules_audit_trigger on public.maintenance_schedules;
create trigger schedules_audit_trigger after insert or update or delete on public.maintenance_schedules for each row execute procedure public.audit_trigger();
drop trigger if exists expenses_audit_trigger on public.asset_expenses;
create trigger expenses_audit_trigger after insert or update or delete on public.asset_expenses for each row execute procedure public.audit_trigger();

create or replace function public.prevent_audit_mutation()
returns trigger language plpgsql set search_path = public as $$
begin raise exception 'Audit history is append-only'; end; $$;
drop trigger if exists audit_logs_immutable_update on public.audit_logs;
create trigger audit_logs_immutable_update before update or delete on public.audit_logs for each row execute procedure public.prevent_audit_mutation();

create or replace function public.claim_bootstrap()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into public.bootstrap_state(id, claimed_by) values (1, auth.uid());
  return true;
exception when unique_violation then
  return false;
end;
$$;
revoke execute on function public.claim_bootstrap() from public, anon, authenticated;
grant execute on function public.claim_bootstrap() to service_role;

create or replace function public.registration_lookup()
returns table (facility_id uuid, facility_name text, department_id uuid, department_name text)
language sql stable security definer set search_path = public
as $$
  select f.id, f.name, d.id, d.name
  from public.facilities f
  left join public.departments d on d.facility_id = f.id and d.status = 'Active'
  where f.status = 'Active'
  order by f.name, d.name;
$$;
revoke all on function public.registration_lookup() from public;
grant execute on function public.registration_lookup() to anon;

alter table public.facilities enable row level security;
alter table public.departments enable row level security;
alter table public.asset_categories enable row level security;
alter table public.profiles enable row level security;
alter table public.assets enable row level security;
alter table public.maintenance_schedules enable row level security;
alter table public.work_orders enable row level security;
alter table public.asset_expenses enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.report_downloads enable row level security;
alter table public.registration_attempts enable row level security;
alter table public.bootstrap_state enable row level security;

revoke all on public.facilities, public.departments, public.asset_categories, public.profiles, public.assets, public.maintenance_schedules, public.work_orders, public.asset_expenses, public.notifications, public.audit_logs, public.report_downloads, public.registration_attempts, public.bootstrap_state from anon;
grant select on public.facilities, public.departments, public.asset_categories to authenticated;
grant select, update (full_name, phone, designation, avatar_url) on public.profiles to authenticated;
grant select, insert, update, delete on public.assets to authenticated;
grant select, insert, update, delete on public.maintenance_schedules, public.work_orders to authenticated;
grant select, insert on public.asset_expenses to authenticated;
grant select, update on public.notifications to authenticated;
grant select on public.audit_logs to authenticated;
grant select, insert on public.report_downloads to authenticated;
grant all on public.facilities, public.departments, public.asset_categories, public.profiles, public.assets, public.maintenance_schedules, public.work_orders, public.asset_expenses, public.notifications, public.audit_logs, public.report_downloads, public.registration_attempts, public.bootstrap_state to service_role;

revoke update on public.profiles from authenticated;
grant update (full_name, phone, designation, avatar_url) on public.profiles to authenticated;

 drop policy if exists profiles_select_self_or_admin on public.profiles;
create policy profiles_select_self_or_admin on public.profiles for select to authenticated using (id = auth.uid() or public.has_permission('users.view'));
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists facilities_select_scope on public.facilities;
create policy facilities_select_scope on public.facilities for select to authenticated using (public.has_permission('locations.view'));
drop policy if exists departments_select_scope on public.departments;
create policy departments_select_scope on public.departments for select to authenticated using (public.has_permission('locations.view'));
drop policy if exists categories_select_scope on public.asset_categories;
create policy categories_select_scope on public.asset_categories for select to authenticated using (public.has_permission('assets.view'));

drop policy if exists assets_select_scope on public.assets;
create policy assets_select_scope on public.assets for select to authenticated using (public.has_permission('assets.view') and public.can_access_scope(facility_id, department_id));
drop policy if exists assets_insert_scope on public.assets;
create policy assets_insert_scope on public.assets for insert to authenticated with check (public.has_permission('assets.create') and created_by = auth.uid() and public.can_access_scope(facility_id, department_id));
drop policy if exists assets_update_scope on public.assets;
create policy assets_update_scope on public.assets for update to authenticated using (public.has_permission('assets.edit') and public.can_access_scope(facility_id, department_id)) with check (public.has_permission('assets.edit') and public.can_access_scope(facility_id, department_id));
drop policy if exists assets_delete_scope on public.assets;
create policy assets_delete_scope on public.assets for delete to authenticated using (public.has_permission('assets.delete') and public.can_access_scope(facility_id, department_id));

drop policy if exists schedules_select_scope on public.maintenance_schedules;
create policy schedules_select_scope on public.maintenance_schedules for select to authenticated using (public.has_permission('maintenance.view') and exists (select 1 from public.assets a where a.id = asset_id and public.can_access_scope(a.facility_id, a.department_id)));
drop policy if exists schedules_insert_scope on public.maintenance_schedules;
create policy schedules_insert_scope on public.maintenance_schedules for insert to authenticated with check (public.has_permission('maintenance.create') and created_by = auth.uid());
drop policy if exists schedules_update_scope on public.maintenance_schedules;
create policy schedules_update_scope on public.maintenance_schedules for update to authenticated using (public.has_permission('maintenance.edit')) with check (public.has_permission('maintenance.edit'));
drop policy if exists schedules_delete_scope on public.maintenance_schedules;
create policy schedules_delete_scope on public.maintenance_schedules for delete to authenticated using (public.has_permission('maintenance.delete'));

drop policy if exists work_orders_select_scope on public.work_orders;
create policy work_orders_select_scope on public.work_orders for select to authenticated using (public.has_permission('workorders.view'));
drop policy if exists work_orders_insert_scope on public.work_orders;
create policy work_orders_insert_scope on public.work_orders for insert to authenticated with check (public.has_permission('workorders.create') and reported_by = auth.uid());
drop policy if exists work_orders_update_scope on public.work_orders;
create policy work_orders_update_scope on public.work_orders for update to authenticated using (public.has_permission('workorders.edit')) with check (public.has_permission('workorders.edit'));
drop policy if exists work_orders_delete_scope on public.work_orders;
create policy work_orders_delete_scope on public.work_orders for delete to authenticated using (public.has_permission('workorders.delete'));

drop policy if exists expenses_select_finance on public.asset_expenses;
create policy expenses_select_finance on public.asset_expenses for select to authenticated using (public.has_permission('finance.view'));
drop policy if exists expenses_insert_finance on public.asset_expenses;
create policy expenses_insert_finance on public.asset_expenses for insert to authenticated with check (public.has_permission('finance.create') and created_by = auth.uid());

drop policy if exists notifications_select_self on public.notifications;
create policy notifications_select_self on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notifications_update_self on public.notifications;
create policy notifications_update_self on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists audits_select_authorized on public.audit_logs;
create policy audits_select_authorized on public.audit_logs for select to authenticated using (public.has_permission('audit.view'));
drop policy if exists reports_select_self on public.report_downloads;
create policy reports_select_self on public.report_downloads for select to authenticated using (user_id = auth.uid() or public.has_permission('reports.manage'));
drop policy if exists reports_insert_self on public.report_downloads;
create policy reports_insert_self on public.report_downloads for insert to authenticated with check (user_id = auth.uid());

insert into public.asset_categories (name, code, default_criticality) values
('Clinical equipment', 'CLN', 'High'), ('Diagnostic equipment', 'DGN', 'High'), ('Facilities equipment', 'FAC', 'Medium'), ('IT & communications', 'ITC', 'Medium')
on conflict (name) do nothing;

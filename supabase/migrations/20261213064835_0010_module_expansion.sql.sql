/*
# AVRON 360 module expansion: vendors, locations, inventory, procurement, transfers, inspections, disposal, contracts, warranty, insurance

1. New tables (all additive; no existing table is altered destructively)
- `vendors`: supplier directory with GST/PAN, payment terms, and bank details (bank details withheld from browser clients via column-level grants).
- `locations`: hierarchical room/wing level locations under a facility and department, with optional parent location.
- `inventory_items`: spare parts catalogue with stock levels, reorder points, unit cost, vendor, and storage location.
- `stock_movements`: append-style stock ledger (receipt, issue, return, adjustment, transfer) with database-side negative-stock guard.
- `purchase_requests` + `purchase_request_items`: procurement requisitions with approval workflow.
- `purchase_orders` + `purchase_order_items`: vendor orders with GST, discounts, shipping, totals, and partial receiving.
- `asset_transfers`: asset movement between facility/department/location with request-approve-dispatch-complete workflow.
- `asset_inspections` + `inspection_checklist_items`: scheduled/manual inspections with pass/fail and checklist results.
- `asset_disposals`: disposal requests with financial values and approval workflow.
- `service_contracts`: AMC/CMC contracts with vendor, coverage, SLA, and renewal dates.
- `asset_warranties`, `asset_insurance_policies`: per-asset warranty and insurance coverage.

2. Security
- RLS enabled on every new table; no anon access at all.
- Policies reuse the existing SECURITY DEFINER helpers `has_permission` and `can_access_scope`.
- `vendors.bank_details` is excluded from the authenticated SELECT/INSERT/UPDATE column grants; only `service_role` reads it.
- Audit triggers record create/update/delete into the append-only `audit_logs`.
- Stock movements guard against negative stock inside the database (trigger), not just the UI.

3. Important notes
- All monetary columns use numeric(14,2); no floating point.
- Codes are unique and supplied by the service layer (DEMO- prefix for seed records).
- Every table carries created_at/updated_at where mutable.
*/

create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  vendor_code text not null unique,
  vendor_name text not null,
  vendor_category text not null default 'General',
  contact_person text, email text, phone text, address text,
  gst_number text, pan_number text, payment_terms text, bank_details text,
  rating numeric(2,1) check (rating is null or (rating >= 0 and rating <= 5)),
  status text not null default 'Active' check (status in ('Active', 'Inactive', 'Blacklisted')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete restrict,
  department_id uuid references public.departments(id) on delete set null,
  parent_location_id uuid references public.locations(id) on delete set null,
  location_name text not null,
  location_code text not null unique,
  floor text, room_number text, description text,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  item_code text not null unique,
  item_name text not null,
  category text not null default 'Spares',
  description text, manufacturer text, model text,
  unit_of_measure text not null default 'Nos',
  current_stock numeric(14,3) not null default 0 check (current_stock >= 0),
  minimum_stock numeric(14,3) not null default 0,
  reorder_level numeric(14,3) not null default 0,
  unit_cost numeric(14,2) not null default 0,
  vendor_id uuid references public.vendors(id) on delete set null,
  facility_id uuid references public.facilities(id) on delete set null,
  storage_location text,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  movement_code text not null unique,
  item_id uuid not null references public.inventory_items(id) on delete restrict,
  movement_type text not null check (movement_type in ('Receipt', 'Issue', 'Return', 'Adjustment', 'Transfer')),
  quantity numeric(14,3) not null check (quantity > 0),
  unit_cost numeric(14,2),
  movement_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  reference text, notes text,
  facility_id uuid references public.facilities(id) on delete set null,
  performed_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  pr_code text not null unique,
  facility_id uuid references public.facilities(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  requested_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  approved_by uuid references public.profiles(id) on delete set null,
  status text not null default 'Submitted' check (status in ('Draft', 'Submitted', 'Approved', 'Rejected', 'Converted')),
  needed_by date, notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_request_items (
  id uuid primary key default gen_random_uuid(),
  pr_id uuid not null references public.purchase_requests(id) on delete cascade,
  inventory_item_id uuid references public.inventory_items(id) on delete set null,
  item_name text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  estimated_unit_cost numeric(14,2) not null default 0
);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_code text not null unique,
  vendor_id uuid references public.vendors(id) on delete restrict,
  pr_id uuid references public.purchase_requests(id) on delete set null,
  facility_id uuid references public.facilities(id) on delete set null,
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Partially Received', 'Received', 'Completed', 'Cancelled')),
  order_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  expected_delivery date,
  subtotal numeric(14,2) not null default 0,
  gst_amount numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  shipping_charges numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0,
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  po_id uuid not null references public.purchase_orders(id) on delete cascade,
  inventory_item_id uuid references public.inventory_items(id) on delete set null,
  item_name text not null,
  quantity_ordered numeric(14,3) not null check (quantity_ordered > 0),
  quantity_received numeric(14,3) not null default 0 check (quantity_received >= 0),
  unit_cost numeric(14,2) not null default 0
);

create table if not exists public.asset_transfers (
  id uuid primary key default gen_random_uuid(),
  transfer_code text not null unique,
  asset_id uuid not null references public.assets(id) on delete restrict,
  source_facility_id uuid references public.facilities(id) on delete set null,
  source_department_id uuid references public.departments(id) on delete set null,
  source_location_id uuid references public.locations(id) on delete set null,
  destination_facility_id uuid references public.facilities(id) on delete restrict,
  destination_department_id uuid references public.departments(id) on delete set null,
  destination_location_id uuid references public.locations(id) on delete set null,
  requested_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  approved_by uuid references public.profiles(id) on delete set null,
  transfer_reason text,
  request_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  approval_date date, transfer_date date,
  status text not null default 'Requested' check (status in ('Requested', 'Approved', 'Rejected', 'Dispatched', 'Completed', 'Cancelled')),
  remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.asset_inspections (
  id uuid primary key default gen_random_uuid(),
  inspection_code text not null unique,
  asset_id uuid not null references public.assets(id) on delete restrict,
  inspection_type text not null default 'Manual' check (inspection_type in ('Scheduled', 'Manual')),
  inspector uuid references public.profiles(id) on delete set null,
  scheduled_date date, inspection_date date,
  condition_assessment text not null default 'Good' check (condition_assessment in ('New', 'Good', 'Fair', 'Poor', 'Critical')),
  result text not null default 'Pending' check (result in ('Pending', 'Pass', 'Fail')),
  critical_finding boolean not null default false,
  corrective_action text, notes text,
  next_inspection_date date,
  status text not null default 'Open' check (status in ('Open', 'Completed', 'Cancelled')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inspection_checklist_items (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.asset_inspections(id) on delete cascade,
  item_text text not null,
  result text not null default 'Pending' check (result in ('Pending', 'Pass', 'Fail', 'N/A')),
  remarks text
);

create table if not exists public.asset_disposals (
  id uuid primary key default gen_random_uuid(),
  disposal_code text not null unique,
  asset_id uuid not null references public.assets(id) on delete restrict,
  disposal_reason text not null,
  disposal_method text not null default 'Sale' check (disposal_method in ('Sale', 'Scrap', 'Donation', 'Trade-in', 'Destruction')),
  requested_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  approved_by uuid references public.profiles(id) on delete set null,
  request_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  approval_date date, disposal_date date,
  original_acquisition_cost numeric(14,2),
  current_book_value numeric(14,2),
  disposal_value numeric(14,2),
  financial_notes text,
  status text not null default 'Requested' check (status in ('Requested', 'Under Review', 'Approved', 'Rejected', 'Completed', 'Cancelled')),
  supporting_documents text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_contracts (
  id uuid primary key default gen_random_uuid(),
  contract_number text not null unique,
  contract_type text not null default 'AMC' check (contract_type in ('AMC', 'CMC')),
  vendor_id uuid references public.vendors(id) on delete set null,
  asset_id uuid references public.assets(id) on delete set null,
  start_date date not null, end_date date not null,
  contract_amount numeric(14,2) not null default 0,
  service_frequency text, sla_terms text,
  renewal_reminder_date date,
  status text not null default 'Active' check (status in ('Active', 'Expired', 'Terminated')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.asset_warranties (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets(id) on delete cascade,
  warranty_type text not null default 'Manufacturer' check (warranty_type in ('Manufacturer', 'Extended', 'Dealer')),
  provider text, start_date date, end_date date, terms text,
  claim_contact text,
  status text not null default 'Active' check (status in ('Active', 'Expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.asset_insurance_policies (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets(id) on delete cascade,
  policy_number text not null unique,
  provider text, insured_value numeric(14,2), premium numeric(14,2),
  start_date date, end_date date, renewal_date date,
  terms text,
  status text not null default 'Active' check (status in ('Active', 'Expired', 'Lapsed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists locations_facility_idx on public.locations(facility_id, department_id);
create index if not exists inventory_facility_idx on public.inventory_items(facility_id);
create index if not exists inventory_low_stock_idx on public.inventory_items(current_stock, reorder_level);
create index if not exists stock_moves_item_idx on public.stock_movements(item_id, movement_date);
create index if not exists pr_status_idx on public.purchase_requests(status);
create index if not exists po_status_idx on public.purchase_orders(status, vendor_id);
create index if not exists transfers_asset_idx on public.asset_transfers(asset_id, status);
create index if not exists inspections_asset_idx on public.asset_inspections(asset_id, scheduled_date);
create index if not exists disposals_asset_idx on public.asset_disposals(asset_id, status);
create index if not exists contracts_dates_idx on public.service_contracts(end_date, status);
create index if not exists warranty_asset_idx on public.asset_warranties(asset_id, end_date);
create index if not exists insurance_asset_idx on public.asset_insurance_policies(asset_id, end_date);

-- ---------- Audit triggers ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;

do $$
declare t text;
begin
  foreach t in array array['vendors','locations','inventory_items','purchase_requests','purchase_orders','asset_transfers','asset_inspections','asset_disposals','service_contracts','asset_warranties','asset_insurance_policies'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute procedure public.touch_updated_at()', t || '_touch_updated_at', t);
    execute format('drop trigger if exists %I on public.%I', t || '_audit_trigger', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute procedure public.audit_trigger()', t || '_audit_trigger', t);
  end loop;
end $$;

drop trigger if exists stock_movements_audit_trigger on public.stock_movements;
create trigger stock_movements_audit_trigger after insert or update or delete on public.stock_movements for each row execute procedure public.audit_trigger();

-- ---------- Negative stock guard ----------
create or replace function public.guard_stock_movement()
returns trigger language plpgsql set search_path = public as $$
declare v_item uuid; v_qty numeric; v_type text; v_stock numeric;
begin
  v_item := new.item_id; v_qty := new.quantity; v_type := new.movement_type;
  if v_type in ('Issue', 'Transfer') then
    select current_stock into v_stock from public.inventory_items where id = v_item for update;
    if v_stock - v_qty < 0 then
      raise exception 'Stock movement rejected: insufficient stock for this item';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists stock_movement_guard on public.stock_movements;
create trigger stock_movement_guard before insert on public.stock_movements for each row execute procedure public.guard_stock_movement();

-- ---------- Transactional stock ledger updater ----------
create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_delta numeric;
begin
  v_delta := case new.movement_type
    when 'Receipt' then new.quantity
    when 'Return' then new.quantity
    when 'Adjustment' then 0
    else -new.quantity end;
  if new.movement_type = 'Adjustment' then
    update public.inventory_items set current_stock = new.quantity where id = new.item_id;
  else
    update public.inventory_items set current_stock = current_stock + v_delta where id = new.item_id;
  end if;
  return new;
end;
$$;
drop trigger if exists stock_movement_apply on public.stock_movements;
create trigger stock_movement_apply after insert on public.stock_movements for each row execute procedure public.apply_stock_movement();

-- ---------- RLS ----------
alter table public.vendors enable row level security;
alter table public.locations enable row level security;
alter table public.inventory_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.purchase_requests enable row level security;
alter table public.purchase_request_items enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.asset_transfers enable row level security;
alter table public.asset_inspections enable row level security;
alter table public.inspection_checklist_items enable row level security;
alter table public.asset_disposals enable row level security;
alter table public.service_contracts enable row level security;
alter table public.asset_warranties enable row level security;
alter table public.asset_insurance_policies enable row level security;

revoke all on public.vendors, public.locations, public.inventory_items, public.stock_movements,
  public.purchase_requests, public.purchase_request_items, public.purchase_orders, public.purchase_order_items,
  public.asset_transfers, public.asset_inspections, public.inspection_checklist_items, public.asset_disposals,
  public.service_contracts, public.asset_warranties, public.asset_insurance_policies from anon;

-- vendors: bank_details withheld from browser clients
grant select (id, vendor_code, vendor_name, vendor_category, contact_person, email, phone, address, gst_number, pan_number, payment_terms, rating, status, notes, created_at, updated_at) on public.vendors to authenticated;
grant insert (id, vendor_code, vendor_name, vendor_category, contact_person, email, phone, address, gst_number, pan_number, payment_terms, rating, status, notes) on public.vendors to authenticated;
grant update (vendor_name, vendor_category, contact_person, email, phone, address, gst_number, pan_number, payment_terms, rating, status, notes) on public.vendors to authenticated;
grant delete on public.vendors to authenticated;

grant select, insert, update, delete on public.locations, public.inventory_items to authenticated;
grant select, insert on public.stock_movements to authenticated;
grant select, insert, update, delete on public.purchase_requests, public.purchase_request_items, public.purchase_orders, public.purchase_order_items to authenticated;
grant select, insert, update, delete on public.asset_transfers to authenticated;
grant select, insert, update, delete on public.asset_inspections, public.inspection_checklist_items to authenticated;
grant select, insert, update, delete on public.asset_disposals to authenticated;
grant select, insert, update, delete on public.service_contracts to authenticated;
grant select, insert, update, delete on public.asset_warranties, public.asset_insurance_policies to authenticated;

grant all on public.vendors, public.locations, public.inventory_items, public.stock_movements,
  public.purchase_requests, public.purchase_request_items, public.purchase_orders, public.purchase_order_items,
  public.asset_transfers, public.asset_inspections, public.inspection_checklist_items, public.asset_disposals,
  public.service_contracts, public.asset_warranties, public.asset_insurance_policies to service_role;

-- ---------- Policies (read scoped; write permission-gated) ----------
drop policy if exists vendors_select on public.vendors;
create policy vendors_select on public.vendors for select to authenticated using (public.has_permission('vendors.view'));
drop policy if exists vendors_insert on public.vendors;
create policy vendors_insert on public.vendors for insert to authenticated with check (public.has_permission('vendors.create'));
drop policy if exists vendors_update on public.vendors;
create policy vendors_update on public.vendors for update to authenticated using (public.has_permission('vendors.edit')) with check (public.has_permission('vendors.edit'));
drop policy if exists vendors_delete on public.vendors;
create policy vendors_delete on public.vendors for delete to authenticated using (public.has_permission('vendors.delete'));

drop policy if exists locations_select_scope on public.locations;
create policy locations_select_scope on public.locations for select to authenticated using (public.has_permission('locations.view') and public.can_access_scope(facility_id, department_id));
drop policy if exists locations_insert_scope on public.locations;
create policy locations_insert_scope on public.locations for insert to authenticated with check (public.has_permission('locations.view') and public.can_access_scope(facility_id, department_id));
drop policy if exists locations_update_scope on public.locations;
create policy locations_update_scope on public.locations for update to authenticated using (public.has_permission('locations.view') and public.can_access_scope(facility_id, department_id)) with check (public.has_permission('locations.view') and public.can_access_scope(facility_id, department_id));
drop policy if exists locations_delete_scope on public.locations;
create policy locations_delete_scope on public.locations for delete to authenticated using (public.has_permission('locations.view') and public.can_access_scope(facility_id, department_id));

drop policy if exists inventory_select_scope on public.inventory_items;
create policy inventory_select_scope on public.inventory_items for select to authenticated using (public.has_permission('inventory.view') and public.can_access_scope(facility_id, null));
drop policy if exists inventory_insert_scope on public.inventory_items;
create policy inventory_insert_scope on public.inventory_items for insert to authenticated with check (public.has_permission('inventory.create') and public.can_access_scope(facility_id, null));
drop policy if exists inventory_update_scope on public.inventory_items;
create policy inventory_update_scope on public.inventory_items for update to authenticated using (public.has_permission('inventory.edit') and public.can_access_scope(facility_id, null)) with check (public.has_permission('inventory.edit') and public.can_access_scope(facility_id, null));
drop policy if exists inventory_delete_scope on public.inventory_items;
create policy inventory_delete_scope on public.inventory_items for delete to authenticated using (public.has_permission('inventory.delete') and public.can_access_scope(facility_id, null));

drop policy if exists stock_moves_select on public.stock_movements;
create policy stock_moves_select on public.stock_movements for select to authenticated using (public.has_permission('inventory.view'));
drop policy if exists stock_moves_insert on public.stock_movements;
create policy stock_moves_insert on public.stock_movements for insert to authenticated with check (public.has_permission('inventory.create') and performed_by = auth.uid());

drop policy if exists pr_select on public.purchase_requests;
create policy pr_select on public.purchase_requests for select to authenticated using (public.has_permission('procurement.view') and public.can_access_scope(facility_id, department_id));
drop policy if exists pr_insert on public.purchase_requests;
create policy pr_insert on public.purchase_requests for insert to authenticated with check (public.has_permission('procurement.create') and requested_by = auth.uid() and public.can_access_scope(facility_id, department_id));
drop policy if exists pr_update on public.purchase_requests;
create policy pr_update on public.purchase_requests for update to authenticated using (public.has_permission('procurement.edit')) with check (public.has_permission('procurement.edit'));
drop policy if exists pr_delete on public.purchase_requests;
create policy pr_delete on public.purchase_requests for delete to authenticated using (public.has_permission('procurement.delete'));

drop policy if exists pr_items_select on public.purchase_request_items;
create policy pr_items_select on public.purchase_request_items for select to authenticated using (exists (select 1 from public.purchase_requests p where p.id = pr_id and public.has_permission('procurement.view')));
drop policy if exists pr_items_insert on public.purchase_request_items;
create policy pr_items_insert on public.purchase_request_items for insert to authenticated with check (exists (select 1 from public.purchase_requests p where p.id = pr_id and public.has_permission('procurement.create')));
drop policy if exists pr_items_update on public.purchase_request_items;
create policy pr_items_update on public.purchase_request_items for update to authenticated using (exists (select 1 from public.purchase_requests p where p.id = pr_id and public.has_permission('procurement.edit'))) with check (exists (select 1 from public.purchase_requests p where p.id = pr_id and public.has_permission('procurement.edit')));
drop policy if exists pr_items_delete on public.purchase_request_items;
create policy pr_items_delete on public.purchase_request_items for delete to authenticated using (exists (select 1 from public.purchase_requests p where p.id = pr_id and public.has_permission('procurement.delete')));

drop policy if exists po_select on public.purchase_orders;
create policy po_select on public.purchase_orders for select to authenticated using (public.has_permission('procurement.view') and public.can_access_scope(facility_id, null));
drop policy if exists po_insert on public.purchase_orders;
create policy po_insert on public.purchase_orders for insert to authenticated with check (public.has_permission('procurement.create') and public.can_access_scope(facility_id, null));
drop policy if exists po_update on public.purchase_orders;
create policy po_update on public.purchase_orders for update to authenticated using (public.has_permission('procurement.edit')) with check (public.has_permission('procurement.edit'));
drop policy if exists po_delete on public.purchase_orders;
create policy po_delete on public.purchase_orders for delete to authenticated using (public.has_permission('procurement.delete'));

drop policy if exists po_items_select on public.purchase_order_items;
create policy po_items_select on public.purchase_order_items for select to authenticated using (exists (select 1 from public.purchase_orders p where p.id = po_id and public.has_permission('procurement.view')));
drop policy if exists po_items_insert on public.purchase_order_items;
create policy po_items_insert on public.purchase_order_items for insert to authenticated with check (exists (select 1 from public.purchase_orders p where p.id = po_id and public.has_permission('procurement.create')));
drop policy if exists po_items_update on public.purchase_order_items;
create policy po_items_update on public.purchase_order_items for update to authenticated using (exists (select 1 from public.purchase_orders p where p.id = po_id and public.has_permission('procurement.edit'))) with check (exists (select 1 from public.purchase_orders p where p.id = po_id and public.has_permission('procurement.edit')));
drop policy if exists po_items_delete on public.purchase_order_items;
create policy po_items_delete on public.purchase_order_items for delete to authenticated using (exists (select 1 from public.purchase_orders p where p.id = po_id and public.has_permission('procurement.delete')));

drop policy if exists transfers_select on public.asset_transfers;
create policy transfers_select on public.asset_transfers for select to authenticated using (public.has_permission('transfers.view') and public.can_access_scope(source_facility_id, source_department_id));
drop policy if exists transfers_insert on public.asset_transfers;
create policy transfers_insert on public.asset_transfers for insert to authenticated with check (public.has_permission('transfers.create') and requested_by = auth.uid());
drop policy if exists transfers_update on public.asset_transfers;
create policy transfers_update on public.asset_transfers for update to authenticated using (public.has_permission('transfers.edit')) with check (public.has_permission('transfers.edit'));
drop policy if exists transfers_delete on public.asset_transfers;
create policy transfers_delete on public.asset_transfers for delete to authenticated using (public.has_permission('transfers.delete'));

drop policy if exists inspections_select on public.asset_inspections;
create policy inspections_select on public.asset_inspections for select to authenticated using (public.has_permission('inspections.view') and exists (select 1 from public.assets a where a.id = asset_id and public.can_access_scope(a.facility_id, a.department_id)));
drop policy if exists inspections_insert on public.asset_inspections;
create policy inspections_insert on public.asset_inspections for insert to authenticated with check (public.has_permission('inspections.create') and created_by = auth.uid());
drop policy if exists inspections_update on public.asset_inspections;
create policy inspections_update on public.asset_inspections for update to authenticated using (public.has_permission('inspections.edit')) with check (public.has_permission('inspections.edit'));
drop policy if exists inspections_delete on public.asset_inspections;
create policy inspections_delete on public.asset_inspections for delete to authenticated using (public.has_permission('inspections.delete'));

drop policy if exists checklist_select on public.inspection_checklist_items;
create policy checklist_select on public.inspection_checklist_items for select to authenticated using (exists (select 1 from public.asset_inspections i where i.id = inspection_id and public.has_permission('inspections.view')));
drop policy if exists checklist_insert on public.inspection_checklist_items;
create policy checklist_insert on public.inspection_checklist_items for insert to authenticated with check (exists (select 1 from public.asset_inspections i where i.id = inspection_id and public.has_permission('inspections.create')));
drop policy if exists checklist_update on public.inspection_checklist_items;
create policy checklist_update on public.inspection_checklist_items for update to authenticated using (exists (select 1 from public.asset_inspections i where i.id = inspection_id and public.has_permission('inspections.edit'))) with check (exists (select 1 from public.asset_inspections i where i.id = inspection_id and public.has_permission('inspections.edit')));
drop policy if exists checklist_delete on public.inspection_checklist_items;
create policy checklist_delete on public.inspection_checklist_items for delete to authenticated using (exists (select 1 from public.asset_inspections i where i.id = inspection_id and public.has_permission('inspections.delete')));

drop policy if exists disposals_select on public.asset_disposals;
create policy disposals_select on public.asset_disposals for select to authenticated using (public.has_permission('disposal.view') and exists (select 1 from public.assets a where a.id = asset_id and public.can_access_scope(a.facility_id, a.department_id)));
drop policy if exists disposals_insert on public.asset_disposals;
create policy disposals_insert on public.asset_disposals for insert to authenticated with check (public.has_permission('disposal.create') and requested_by = auth.uid());
drop policy if exists disposals_update on public.asset_disposals;
create policy disposals_update on public.asset_disposals for update to authenticated using (public.has_permission('disposal.edit')) with check (public.has_permission('disposal.edit'));
drop policy if exists disposals_delete on public.asset_disposals;
create policy disposals_delete on public.asset_disposals for delete to authenticated using (public.has_permission('disposal.delete'));

drop policy if exists contracts_select on public.service_contracts;
create policy contracts_select on public.service_contracts for select to authenticated using (public.has_permission('contracts.view'));
drop policy if exists contracts_insert on public.service_contracts;
create policy contracts_insert on public.service_contracts for insert to authenticated with check (public.has_permission('contracts.create'));
drop policy if exists contracts_update on public.service_contracts;
create policy contracts_update on public.service_contracts for update to authenticated using (public.has_permission('contracts.edit')) with check (public.has_permission('contracts.edit'));
drop policy if exists contracts_delete on public.service_contracts;
create policy contracts_delete on public.service_contracts for delete to authenticated using (public.has_permission('contracts.delete'));

drop policy if exists warranty_select on public.asset_warranties;
create policy warranty_select on public.asset_warranties for select to authenticated using (public.has_permission('assets.view') and exists (select 1 from public.assets a where a.id = asset_id and public.can_access_scope(a.facility_id, a.department_id)));
drop policy if exists warranty_insert on public.asset_warranties;
create policy warranty_insert on public.asset_warranties for insert to authenticated with check (public.has_permission('assets.create'));
drop policy if exists warranty_update on public.asset_warranties;
create policy warranty_update on public.asset_warranties for update to authenticated using (public.has_permission('assets.edit')) with check (public.has_permission('assets.edit'));
drop policy if exists warranty_delete on public.asset_warranties;
create policy warranty_delete on public.asset_warranties for delete to authenticated using (public.has_permission('assets.delete'));

drop policy if exists insurance_select on public.asset_insurance_policies;
create policy insurance_select on public.asset_insurance_policies for select to authenticated using (public.has_permission('assets.view') and exists (select 1 from public.assets a where a.id = asset_id and public.can_access_scope(a.facility_id, a.department_id)));
drop policy if exists insurance_insert on public.asset_insurance_policies;
create policy insurance_insert on public.asset_insurance_policies for insert to authenticated with check (public.has_permission('assets.create'));
drop policy if exists insurance_update on public.asset_insurance_policies;
create policy insurance_update on public.asset_insurance_policies for update to authenticated using (public.has_permission('assets.edit')) with check (public.has_permission('assets.edit'));
drop policy if exists insurance_delete on public.asset_insurance_policies;
create policy insurance_delete on public.asset_insurance_policies for delete to authenticated using (public.has_permission('assets.delete'));

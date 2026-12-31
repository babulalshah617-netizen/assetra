/*
# Demo seed fix: add missing facility/department pairings

1. Purpose
- The demo seed references Pathology at ACH-002 and Information Technology at ASD-003, but those departments only existed at other facilities, so 13 assets could not be linked.

2. Changes
- Adds two department rows: Pathology (D-PTH) at AVRON CityCare Hospital, Information Technology (D-IT) at AVRON Specialty & Diagnostics Centre. Codes stay per-facility; no existing rows touched.

3. Safety
- Idempotent `where not exists` guard; no schema changes.
*/

insert into public.departments (facility_id, name, code, status)
select f.id, v.name, v.code, 'Active'
from (values
  ('ACH-002', 'Pathology', 'D-PTH'),
  ('ASD-003', 'Information Technology', 'D-IT')
) as v(facility_code, name, code)
join public.facilities f on f.code = v.facility_code
where not exists (
  select 1 from public.departments ex
  where ex.facility_id = f.id and ex.code = v.code
);

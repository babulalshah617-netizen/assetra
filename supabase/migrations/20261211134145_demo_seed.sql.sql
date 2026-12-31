/*
# AVRON 360 demo data seed (idempotent, removable)

1. Purpose
- Seeds a realistic fictional demo environment so every AVRON 360 module has meaningful data.
- Everything is marked DEMO and can be removed safely without touching real records.

2. What is seeded
- 3 demo facilities (AVG-001, ACH-002, ASD-003).
- 20 departments across the facilities with D- prefixed codes.
- 57 demo assets across all 4 existing asset categories with realistic manufacturers, models, DEMO- serials, criticality and locations.
- 18 preventive maintenance schedules, 10 corrective work orders (DEMO-WO- prefixed), and 55 asset expenses (Purchase, Maintenance, AMC/CMC, Calibration, Other/insurance).

3. Demo principal
- A hidden service principal (email demo-system@avron360.internal) is created in auth.users with an unknown random password, so it can never sign in; demo rows are attributed to it because created_by must reference a user.

4. Idempotency
- Facilities match on code, departments on (facility_id, code); every demo row uses a fixed UUID derived from md5 of its natural key with `on conflict (id) do update`, so re-running never duplicates.
- Expenses deduplicate on (asset_id, expense_type, expense_date).

5. Safety
- All demo rows identifiable: asset serials start DEMO-, work orders DEMO-WO-, department codes D-, facilities by the three demo codes.
- No schema changes; existing RLS, policies, grants, triggers, edge functions, and real records untouched.
- Dates are relative to current_date so due/overdue states look live.
*/

-- ---------- Demo service principal (cannot sign in: unknown random password) ----------
insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select
  (h1 || '-' || h2 || '-4' || h3 || '-a' || h4 || '-' || h5)::uuid,
  'demo-system@avron360.internal',
  extensions.crypt('avron-demo-principal-' || gen_random_uuid()::text, extensions.gen_salt('bf', 10)),
  now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Demo service principal"}', now(), now()
from (select md5('avron-demo-principal') as h) hx
cross join lateral (select substr(hx.h, 1, 8) as h1, substr(hx.h, 9, 4) as h2, substr(hx.h, 13, 3) as h3, substr(hx.h, 16, 3) as h4, substr(hx.h, 19, 12) as h5) hy
on conflict (id) do nothing;

-- ---------- Facilities ----------
insert into public.facilities (name, code, status)
values
  ('AVRON Demo General Hospital', 'AVG-001', 'Active'),
  ('AVRON CityCare Hospital', 'ACH-002', 'Active'),
  ('AVRON Specialty & Diagnostics Centre', 'ASD-003', 'Active')
on conflict (code) do update set name = excluded.name, status = 'Active';

-- ---------- Departments ----------
insert into public.departments (facility_id, name, code, status)
select f.id, d.name, d.code, 'Active'
from (values
  ('AVG-001', 'Emergency', 'D-EMG'),
  ('AVG-001', 'Intensive Care Unit', 'D-ICU'),
  ('AVG-001', 'Operation Theatre', 'D-OT'),
  ('AVG-001', 'Radiology', 'D-RAD'),
  ('AVG-001', 'Pathology', 'D-PTH'),
  ('AVG-001', 'Cardiology', 'D-CAR'),
  ('AVG-001', 'General Medicine', 'D-GMW'),
  ('AVG-001', 'Orthopaedics', 'D-ORT'),
  ('AVG-001', 'Neurology', 'D-NRO'),
  ('AVG-001', 'Pharmacy', 'D-PHA'),
  ('ACH-002', 'Nursing Administration', 'D-NUA'),
  ('ACH-002', 'Biomedical Engineering', 'D-BME'),
  ('ACH-002', 'CSSD', 'D-CSSD'),
  ('ACH-002', 'Maintenance', 'D-MNT'),
  ('ACH-002', 'Hospital Administration', 'D-HAD'),
  ('ACH-002', 'Information Technology', 'D-IT'),
  ('ACH-002', 'Housekeeping', 'D-HK'),
  ('ASD-003', 'Medical Records', 'D-MRC'),
  ('ASD-003', 'Physiotherapy', 'D-PHT'),
  ('ASD-003', 'Dialysis', 'D-DLY')
) as d(facility_code, name, code)
join public.facilities f on f.code = d.facility_code
where not exists (
  select 1 from public.departments ex
  where ex.facility_id = f.id and ex.code = d.code
);

-- ---------- Demo asset registry ----------
create temp table demo_seed_assets (
  slug text primary key,
  name text, category_code text, facility_code text, dept_code text,
  location text, manufacturer text, model text, serial text,
  criticality text, condition text, maintenance_frequency text,
  installation_date date, warranty_years int, next_maintenance date, record_state text
);

insert into demo_seed_assets values
  ('mri',      'MRI Scanner (1.5T)', 'DGN', 'AVG-001', 'D-RAD', 'Radiology Wing · Ground Floor · MRI Suite', 'Siemens Healthineers', 'Magnetom Sola', 'DEMO-SN-0001', 'Critical', 'Good', 'Half-yearly', current_date - interval '2 years 3 months', 5, current_date + 45, 'active'),
  ('ct',       'CT Scanner (64-slice)', 'DGN', 'AVG-001', 'D-RAD', 'Radiology Wing · Ground Floor · CT Suite', 'GE Healthcare', 'Revolution Apex', 'DEMO-SN-0002', 'Critical', 'Good', 'Half-yearly', current_date - interval '1 year 8 months', 4, current_date + 12, 'active'),
  ('xray1',    'Digital X-Ray Machine', 'DGN', 'AVG-001', 'D-RAD', 'Radiology Wing · First Floor · X-Ray Room 1', 'Dräger', 'Cosinus D77', 'DEMO-SN-0003', 'High', 'Good', 'Quarterly', current_date - interval '2 years 1 months', 3, current_date + 25, 'active'),
  ('xray2',    'Mobile X-Ray Unit', 'DGN', 'AVG-001', 'D-EMG', 'Emergency Ward · Ground Floor · Bay 3', 'Siemens Healthineers', 'Mobilett Mira', 'DEMO-SN-0004', 'High', 'Fair', 'Quarterly', current_date - interval '3 years 5 months', 3, current_date - 6, 'active'),
  ('usg1',     'Ultrasound Machine (Radiology)', 'DGN', 'AVG-001', 'D-RAD', 'Radiology Wing · First Floor · USG Room', 'Philips', 'Affiniti 70', 'DEMO-SN-0005', 'High', 'Good', 'Quarterly', current_date - interval '1 year 2 months', 3, current_date + 60, 'active'),
  ('usg2',     'Portable Ultrasound (POCUS)', 'DGN', 'AVG-001', 'D-EMG', 'Emergency Ward · Ground Floor · Triage', 'Mindray', 'TE Air', 'DEMO-SN-0006', 'Medium', 'New', 'Quarterly', current_date - interval '5 months', 3, current_date + 110, 'active'),
  ('mam',      'Mammography System', 'DGN', 'AVG-001', 'D-RAD', 'Radiology Wing · Second Floor · Womens Imaging', 'Hologic', 'Selenia Dimensions', 'DEMO-SN-0007', 'High', 'Good', 'Half-yearly', current_date - interval '1 year 1 months', 4, current_date + 20, 'active'),
  ('cath',     'C-Arm Image Intensifier', 'DGN', 'AVG-001', 'D-OT', 'OT Complex · Second Floor · OT 2', 'Ziehm Imaging', 'Vision RFD 3D', 'DEMO-SN-0008', 'Critical', 'Good', 'Quarterly', current_date - interval '1 year 6 months', 3, current_date + 8, 'active'),
  ('vent1',    'ICU Ventilator', 'CLN', 'AVG-001', 'D-ICU', 'ICU Zone A · Third Floor · Bed 4', 'Dräger', 'Evita V300', 'DEMO-SN-0009', 'Critical', 'Good', 'Monthly', current_date - interval '1 year 4 months', 3, current_date + 3, 'active'),
  ('vent2',    'ICU Ventilator (Backup)', 'CLN', 'AVG-001', 'D-ICU', 'ICU Zone B · Third Floor · Bed 9', 'Medtronic', 'Puritan Bennett 980', 'DEMO-SN-0010', 'Critical', 'Good', 'Monthly', current_date - interval '2 years 2 months', 3, current_date + 15, 'active'),
  ('vent3',    'Neonatal Ventilator', 'CLN', 'AVG-001', 'D-ICU', 'NICU · Third Floor · Bed 2', 'Fisher & Paykel', 'FP-950', 'DEMO-SN-0011', 'Critical', 'Good', 'Monthly', current_date - interval '8 months', 3, current_date + 28, 'active'),
  ('defib1',   'Defibrillator (ICU)', 'CLN', 'AVG-001', 'D-ICU', 'ICU Zone A · Third Floor · Nurses Station', 'ZOLL Medical', 'R Series', 'DEMO-SN-0012', 'Critical', 'Good', 'Monthly', current_date - interval '1 year 3 months', 3, current_date + 5, 'active'),
  ('defib2',   'Defibrillator (Emergency)', 'CLN', 'AVG-001', 'D-EMG', 'Emergency Ward · Ground Floor · Bay 1', 'Philips', 'HeartStart MRx', 'DEMO-SN-0013', 'Critical', 'Good', 'Monthly', current_date - interval '1 year 1 months', 3, current_date + 18, 'active'),
  ('inf1',     'Infusion Pump (ICU)', 'CLN', 'AVG-001', 'D-ICU', 'ICU Zone A · Third Floor · Bed 1', 'Baxter', 'Sigma Spectrum', 'DEMO-SN-0014', 'High', 'Good', 'Monthly', current_date - interval '1 year 1 months', 2, current_date + 9, 'active'),
  ('inf2',     'Infusion Pump (ICU)', 'CLN', 'AVG-001', 'D-ICU', 'ICU Zone B · Third Floor · Bed 7', 'Baxter', 'Sigma Spectrum', 'DEMO-SN-0015', 'High', 'Fair', 'Monthly', current_date - interval '2 years 7 months', 2, current_date + 30, 'active'),
  ('syr',      'Syringe Pump', 'CLN', 'AVG-001', 'D-ICU', 'NICU · Third Floor · Bed 3', 'Fresenius Kabi', 'Agilia SP', 'DEMO-SN-0016', 'High', 'Good', 'Monthly', current_date - interval '1 year 4 months', 2, current_date + 21, 'active'),
  ('mon1',     'Patient Monitor (ICU)', 'CLN', 'AVG-001', 'D-ICU', 'ICU Zone A · Third Floor · Bed 2', 'Mindray', 'uMEC12', 'DEMO-SN-0017', 'High', 'Good', 'Quarterly', current_date - interval '1 year 2 months', 3, current_date + 33, 'active'),
  ('mon2',     'Patient Monitor (Emergency)', 'CLN', 'AVG-001', 'D-EMG', 'Emergency Ward · Ground Floor · Bay 2', 'Mindray', 'uMEC12', 'DEMO-SN-0018', 'High', 'Good', 'Quarterly', current_date - interval '1 year 2 months', 3, current_date + 33, 'active'),
  ('ecg1',     'ECG Machine (12-lead)', 'CLN', 'AVG-001', 'D-CAR', 'Cardiology OPD · First Floor · Room 104', 'Contec', 'ECG1200G', 'DEMO-SN-0019', 'Medium', 'Good', 'Half-yearly', current_date - interval '1 year 6 months', 2, current_date + 52, 'active'),
  ('ecg2',     'Stress ECG Treadmill System', 'CLN', 'AVG-001', 'D-CAR', 'Cardiology OPD · First Floor · Room 106', 'Schiller', 'CARDIOVIT AT-102', 'DEMO-SN-0020', 'High', 'Good', 'Half-yearly', current_date - interval '1 year 4 months', 3, current_date + 70, 'active'),
  ('ane1',     'Anaesthesia Workstation (OT 1)', 'CLN', 'AVG-001', 'D-OT', 'OT Complex · Second Floor · OT 1', 'Dräger', 'Fabius Plus', 'DEMO-SN-0021', 'Critical', 'Good', 'Monthly', current_date - interval '1 year 9 months', 3, current_date + 2, 'active'),
  ('ane2',     'Anaesthesia Workstation (OT 3)', 'CLN', 'AVG-001', 'D-OT', 'OT Complex · Second Floor · OT 3', 'GE Healthcare', 'Aespire 7900', 'DEMO-SN-0022', 'Critical', 'Fair', 'Monthly', current_date - interval '3 years 3 months', 3, current_date - 15, 'active'),
  ('ott1',     'Operation Theatre Table (OT 1)', 'CLN', 'AVG-001', 'D-OT', 'OT Complex · Second Floor · OT 1', 'Maquet', 'Alphastar 1132', 'DEMO-SN-0023', 'Critical', 'Good', 'Quarterly', current_date - interval '2 years 8 months', 5, current_date + 40, 'active'),
  ('ott2',     'Operation Theatre Table (OT 2)', 'CLN', 'AVG-001', 'D-OT', 'OT Complex · Second Floor · OT 2', 'Maquet', 'Alphastar 1132', 'DEMO-SN-0024', 'Critical', 'Good', 'Quarterly', current_date - interval '2 years 8 months', 5, current_date + 40, 'active'),
  ('slt1',     'Surgical Light (LED, OT 1)', 'CLN', 'AVG-001', 'D-OT', 'OT Complex · Second Floor · OT 1', 'Maquet', 'PowerLED II', 'DEMO-SN-0025', 'High', 'Good', 'Half-yearly', current_date - interval '2 years 8 months', 5, current_date + 90, 'active'),
  ('slt2',     'Surgical Light (LED, OT 3)', 'CLN', 'AVG-001', 'D-OT', 'OT Complex · Second Floor · OT 3', 'Maquet', 'PowerLED II', 'DEMO-SN-0026', 'High', 'Good', 'Half-yearly', current_date - interval '2 years 8 months', 5, current_date + 90, 'active'),
  ('lap',      'Laparoscopy Tower', 'CLN', 'AVG-001', 'D-OT', 'OT Complex · Second Floor · OT 2', 'Karl Storz', 'Image1 S', 'DEMO-SN-0027', 'Critical', 'Good', 'Quarterly', current_date - interval '1 year 5 months', 4, current_date + 55, 'active'),
  ('bed1',     'ICU Bed (Motorised)', 'CLN', 'AVG-001', 'D-ICU', 'ICU Zone A · Third Floor · Bed 5', 'Stryker', 'SV2', 'DEMO-SN-0028', 'Medium', 'Good', 'Half-yearly', current_date - interval '1 year 3 months', 3, current_date + 120, 'active'),
  ('bed2',     'General Ward Bed', 'CLN', 'AVG-001', 'D-GMW', 'General Ward · Fourth Floor · Room 402', 'Stryker', 'Wardray', 'DEMO-SN-0029', 'Low', 'Good', 'Yearly', current_date - interval '2 years', 2, current_date + 160, 'active'),
  ('whl1',     'Wheelchair (Transit)', 'CLN', 'AVG-001', 'D-GMW', 'General Ward · Fourth Floor · Atrium', 'Arjohuntleigh', 'Cruiser', 'DEMO-SN-0030', 'Low', 'Fair', 'Yearly', current_date - interval '3 years 1 months', 1, current_date + 75, 'active'),
  ('dial',     'Dialysis Machine', 'CLN', 'ASD-003', 'D-DLY', 'Dialysis Unit · First Floor · Station 3', 'Fresenius', '4008S', 'DEMO-SN-0031', 'Critical', 'Good', 'Monthly', current_date - interval '1 year 7 months', 3, current_date + 6, 'active'),
  ('ro',       'RO Water System (Dialysis)', 'FAC', 'ASD-003', 'D-DLY', 'Dialysis Unit · First Floor · Plant Room', 'Nipro', 'RO-800', 'DEMO-SN-0032', 'High', 'Good', 'Quarterly', current_date - interval '1 year 7 months', 3, current_date + 47, 'active'),
  ('ana1',     'Fully Automatic Biochemistry Analyser', 'DGN', 'ACH-002', 'D-PTH', 'Pathology Laboratory · First Floor · Bench 1', 'Beckman Coulter', 'AU5800', 'DEMO-SN-0033', 'Critical', 'Good', 'Quarterly', current_date - interval '1 year 5 months', 4, current_date + 14, 'active'),
  ('ana2',     'Hematology Analyser', 'DGN', 'ACH-002', 'D-PTH', 'Pathology Laboratory · First Floor · Bench 2', 'Sysmex', 'XN-550', 'DEMO-SN-0034', 'High', 'Good', 'Quarterly', current_date - interval '1 year 2 months', 3, current_date + 22, 'active'),
  ('ana3',     'Immunoassay Analyser', 'DGN', 'ACH-002', 'D-PTH', 'Pathology Laboratory · First Floor · Bench 3', 'Abbott', 'Architect i1000SR', 'DEMO-SN-0035', 'High', 'Good', 'Quarterly', current_date - interval '2 years 3 months', 3, current_date - 3, 'active'),
  ('coag',     'Coagulation Analyser', 'DGN', 'ACH-002', 'D-PTH', 'Pathology Laboratory · First Floor · Bench 4', 'Sysmex', 'CS-1600', 'DEMO-SN-0036', 'High', 'Good', 'Quarterly', current_date - interval '1 year 1 months', 3, current_date + 65, 'active'),
  ('urit',     'Urine Analyser', 'DGN', 'ACH-002', 'D-PTH', 'Pathology Laboratory · First Floor · Bench 5', 'Dirui', 'H-800', 'DEMO-SN-0037', 'Medium', 'Good', 'Half-yearly', current_date - interval '1 year 1 months', 2, current_date + 82, 'active'),
  ('aut1',     'Autoclave (CSSD, 200L)', 'FAC', 'ACH-002', 'D-CSSD', 'CSSD · Ground Floor · Sterile Zone', 'Getinge', 'HS66', 'DEMO-SN-0038', 'Critical', 'Good', 'Monthly', current_date - interval '1 year 6 months', 3, current_date + 1, 'active'),
  ('aut2',     'Tabletop Autoclave (Lab)', 'FAC', 'ACH-002', 'D-PTH', 'Pathology Laboratory · First Floor · Utility', 'Equitron', 'SMI-160', 'DEMO-SN-0039', 'Medium', 'Good', 'Half-yearly', current_date - interval '2 years 2 months', 2, current_date + 95, 'active'),
  ('frz1',     'Blood Bank Refrigerator', 'FAC', 'ACH-002', 'D-PTH', 'Pathology Laboratory · First Floor · Blood Store', 'Thermo Fisher', 'GP-450', 'DEMO-SN-0040', 'Critical', 'Good', 'Quarterly', current_date - interval '2 years', 4, current_date + 27, 'active'),
  ('frz2',     'Deep Freezer (-40C, Lab)', 'FAC', 'ACH-002', 'D-PTH', 'Pathology Laboratory · First Floor · Sample Store', 'Haier', 'DW-40L358', 'DEMO-SN-0041', 'High', 'Good', 'Quarterly', current_date - interval '1 year 8 months', 3, current_date + 38, 'active'),
  ('incub',    'CO2 Incubator', 'DGN', 'ACH-002', 'D-PTH', 'Pathology Laboratory · Second Floor · Culture Room', 'Binder', 'CB-210', 'DEMO-SN-0042', 'High', 'Good', 'Quarterly', current_date - interval '1 year 4 months', 3, current_date + 51, 'active'),
  ('ups1',     'UPS System (30 kVA, OT Complex)', 'FAC', 'ACH-002', 'D-MNT', 'OT Complex · Second Floor · Electrical Room', 'APC', 'Smart-UPS SRT30', 'DEMO-SN-0043', 'Critical', 'Good', 'Quarterly', current_date - interval '1 year 5 months', 3, current_date + 16, 'active'),
  ('ups2',     'UPS System (20 kVA, ICU)', 'FAC', 'ACH-002', 'D-MNT', 'ICU Zone A · Third Floor · Electrical Room', 'Legrand', 'Keor UPS 20', 'DEMO-SN-0044', 'Critical', 'Fair', 'Quarterly', current_date - interval '2 years 4 months', 2, current_date - 9, 'active'),
  ('gen',      'Diesel Generator (250 kVA)', 'FAC', 'ACH-002', 'D-MNT', 'Utility Block · Ground Floor · Generator Room', 'Kirloskar', 'KOEL 250', 'DEMO-SN-0045', 'Critical', 'Good', 'Monthly', current_date - interval '3 years 2 months', 5, current_date + 4, 'active'),
  ('lift1',    'Elevator (Patient, Block A)', 'FAC', 'ACH-002', 'D-MNT', 'Administrative Block · All Floors · Lift 1', 'Otis', 'Gen2', 'DEMO-SN-0046', 'High', 'Good', 'Monthly', current_date - interval '3 years 6 months', 5, current_date + 11, 'active'),
  ('lift2',    'Elevator (Service, Block B)', 'FAC', 'ACH-002', 'D-MNT', 'Service Wing · All Floors · Lift 2', 'Kone', 'MonoSpace 500', 'DEMO-SN-0047', 'High', 'Good', 'Monthly', current_date - interval '3 years 6 months', 5, current_date + 11, 'active'),
  ('hvac1',    'Air Handling Unit (OT Complex)', 'FAC', 'ACH-002', 'D-MNT', 'OT Complex · Terrace · AHU-1', 'Daikin', 'AHU-ODS', 'DEMO-SN-0048', 'Critical', 'Good', 'Monthly', current_date - interval '2 years 6 months', 4, current_date + 7, 'active'),
  ('hvac2',    'Air Handling Unit (ICU)', 'FAC', 'ACH-002', 'D-MNT', 'ICU Zone A · Terrace · AHU-2', 'Daikin', 'AHU-ODS', 'DEMO-SN-0049', 'Critical', 'Good', 'Monthly', current_date - interval '2 years 6 months', 4, current_date + 7, 'active'),
  ('chiller',  'Chiller Plant (Central)', 'FAC', 'ACH-002', 'D-MNT', 'Utility Block · Terrace · Chiller 1', 'Carrier', '30XW', 'DEMO-SN-0050', 'High', 'Good', 'Quarterly', current_date - interval '2 years 6 months', 4, current_date + 58, 'active'),
  ('boiler',   'Steam Boiler (CSSD)', 'FAC', 'ACH-002', 'D-MNT', 'Utility Block · Ground Floor · Boiler Room', 'Forbes Marshall', 'VAPORAX-300', 'DEMO-SN-0051', 'High', 'Good', 'Monthly', current_date - interval '2 years 1 months', 3, current_date + 19, 'active'),
  ('srv1',     'Server (EMR Application)', 'ITC', 'ASD-003', 'D-IT', 'Server Room · Ground Floor · Rack 1', 'Dell', 'PowerEdge R750', 'DEMO-SN-0052', 'Critical', 'Good', 'Quarterly', current_date - interval '1 year 3 months', 5, current_date + 30, 'active'),
  ('srv2',     'Network Core Switch', 'ITC', 'ASD-003', 'D-IT', 'Server Room · Ground Floor · Rack 1', 'Cisco', 'Catalyst 9300', 'DEMO-SN-0053', 'Critical', 'Good', 'Quarterly', current_date - interval '1 year 3 months', 5, current_date + 30, 'active'),
  ('fw',       'Hospital Firewall Appliance', 'ITC', 'ASD-003', 'D-IT', 'Server Room · Ground Floor · Rack 2', 'Fortinet', 'FortiGate 200F', 'DEMO-SN-0054', 'Critical', 'New', 'Quarterly', current_date - interval '6 months', 3, current_date + 77, 'active'),
  ('pc1',      'Nurse Station Computer (ICU)', 'ITC', 'ASD-003', 'D-IT', 'ICU Zone A · Third Floor · Nurses Station', 'HP', 'ProDesk 400 G9', 'DEMO-SN-0055', 'Medium', 'Good', 'Yearly', current_date - interval '1 year 1 months', 3, current_date + 140, 'active'),
  ('pc2',      'OPD Registration Desktop', 'ITC', 'ASD-003', 'D-MRC', 'Administrative Block · Ground Floor · Counter 2', 'Lenovo', 'ThinkCentre M70q', 'DEMO-SN-0056', 'Low', 'Fair', 'Yearly', current_date - interval '3 years 3 months', 3, current_date - 20, 'active'),
  ('prn1',     'Label Printer (Pharmacy)', 'ITC', 'AVG-001', 'D-PHA', 'Pharmacy Store · Ground Floor · Dispensary', 'Zebra', 'ZD421', 'DEMO-SN-0057', 'Low', 'Good', 'Yearly', current_date - interval '1 year 2 months', 2, current_date + 125, 'active');

-- ---------- Assets ----------
insert into public.assets (id, asset_code, name, category_id, manufacturer, model_number, serial_number,
                           facility_id, department_id, location_text, condition, criticality,
                           record_state, maintenance_required, maintenance_frequency,
                           installation_date, next_maintenance_date, created_by)
select
  (h1 || '-' || h2 || '-4' || h3 || '-a' || h4 || '-' || h5)::uuid,
  'AVR-DEMO-' || upper(substr(md5('avron-demo-' || s.serial), 1, 6)),
  s.name,
  c.id, s.manufacturer, s.model, s.serial,
  f.id, dp.id, s.location, s.condition, s.criticality,
  s.record_state, true, s.maintenance_frequency,
  s.installation_date,
  s.next_maintenance,
  (select id from auth.users where email = 'demo-system@avron360.internal')
from demo_seed_assets s
join public.asset_categories c on c.code = s.category_code
join public.facilities f on f.code = s.facility_code
join public.departments dp on dp.code = s.dept_code and dp.facility_id = f.id
cross join lateral (select md5('avron-demo-' || s.serial) as h) hx
cross join lateral (select substr(hx.h, 1, 8) as h1, substr(hx.h, 9, 4) as h2, substr(hx.h, 13, 3) as h3, substr(hx.h, 16, 3) as h4, substr(hx.h, 19, 12) as h5) hy
on conflict (id) do update
  set name = excluded.name, manufacturer = excluded.manufacturer, model_number = excluded.model_number,
      facility_id = excluded.facility_id, department_id = excluded.department_id,
      location_text = excluded.location_text, condition = excluded.condition,
      criticality = excluded.criticality, record_state = excluded.record_state,
      maintenance_frequency = excluded.maintenance_frequency,
      next_maintenance_date = excluded.next_maintenance_date;

-- ---------- Preventive maintenance schedules (18) ----------
insert into public.maintenance_schedules (id, asset_id, frequency, interval_days, last_completed_date, next_due_date, status, created_by)
select
  (h1 || '-' || h2 || '-4' || h3 || '-a' || h4 || '-' || h5)::uuid,
  a.id,
  a.maintenance_frequency,
  case a.maintenance_frequency when 'Monthly' then 30 when 'Quarterly' then 90 when 'Half-yearly' then 182 when 'Yearly' then 365 else 90 end,
  case when s.slug in ('mri','ct','vent1','ane1','aut1','gen','dial','hvac1') then (current_date - interval '1 month')::date else null end,
  a.next_maintenance_date,
  'Active',
  (select id from auth.users where email = 'demo-system@avron360.internal')
from demo_seed_assets s
join public.assets a on a.serial_number = s.serial
cross join lateral (select md5('avron-demo-sched-' || s.serial) as h) hx
cross join lateral (select substr(hx.h, 1, 8) as h1, substr(hx.h, 9, 4) as h2, substr(hx.h, 13, 3) as h3, substr(hx.h, 16, 3) as h4, substr(hx.h, 19, 12) as h5) hy
where s.slug in ('mri','ct','xray1','vent1','vent2','defib1','inf1','ane1','ane2','aut1','gen','lift1','hvac1','hvac2','dial','ana1','ups1','frz1')
on conflict (id) do update set next_due_date = excluded.next_due_date, frequency = excluded.frequency;

-- ---------- Corrective work orders (10) ----------
insert into public.work_orders (id, work_order_code, asset_id, title, description, priority, status, due_date, completed_at, reported_by)
select
  (h1 || '-' || h2 || '-4' || h3 || '-a' || h4 || '-' || h5)::uuid,
  'DEMO-WO-' || upper(substr(md5('avron-demo-wo-' || w.slug), 1, 5)),
  a.id, w.title, w.description, w.priority, w.status, w.due_date, w.completed_at,
  (select id from auth.users where email = 'demo-system@avron360.internal')
from (values
  ('xray2',  'Mobile X-Ray unit not powering on', 'Unit shuts down intermittently during exposures. Suspect battery pack degradation.', 'High', 'In Progress', (current_date + 2)::date, null::timestamptz),
  ('ane2',   'Anaesthesia workstation vaporizer leak', 'Sevoflurane vaporizer shows minor leak at mount during circle check. OT 3 runs restricted.', 'Critical', 'Reported', (current_date + 1)::date, null::timestamptz),
  ('usg1',   'Ultrasound probe image artifacts', 'Curvilinear probe shows dropouts in near field. Probe may need replacement.', 'Normal', 'Reported', (current_date + 7)::date, null::timestamptz),
  ('mon2',   'Patient monitor NIBP calibration drift', 'NIBP readings drift 8-10 mmHg versus reference on morning check.', 'High', 'Reported', (current_date + 3)::date, null::timestamptz),
  ('ups2',   'UPS battery bank end-of-life', 'ICU UPS batteries fail self-test. Battery bank replacement quoted.', 'Critical', 'In Progress', (current_date + 5)::date, null::timestamptz),
  ('whl1',   'Wheelchair brake replacement', 'Left-side brake pad worn. Route to biomedical workshop.', 'Low', 'Completed', (current_date - 12)::date, (current_date - 10)::timestamptz),
  ('ana3',   'Immunoassay analyser optics cleaning', 'Scheduled corrective visit after cuvette position errors.', 'Normal', 'Completed', (current_date - 20)::date, (current_date - 19)::timestamptz),
  ('inf2',   'Infusion pump occlusion alarm loop', 'Pump raises downstream occlusion alarm with fresh lines. Load sensor suspected.', 'High', 'Reported', (current_date + 4)::date, null::timestamptz),
  ('lift1',  'Elevator door sensor fault', 'Passenger lift 1 door reopens repeatedly at second floor.', 'High', 'In Progress', (current_date + 6)::date, null::timestamptz),
  ('pc2',    'Registration desktop running slowly', 'Desktop exhibits disk errors and slow login. SSD health 8 percent.', 'Normal', 'Reported', (current_date + 9)::date, null::timestamptz)
) as w(slug, title, description, priority, status, due_date, completed_at)
join demo_seed_assets s on s.slug = w.slug
join public.assets a on a.serial_number = s.serial
cross join lateral (select md5('avron-demo-wo-' || w.slug) as h) hx
cross join lateral (select substr(hx.h, 1, 8) as h1, substr(hx.h, 9, 4) as h2, substr(hx.h, 13, 3) as h3, substr(hx.h, 16, 3) as h4, substr(hx.h, 19, 12) as h5) hy
on conflict (id) do update set status = excluded.status, due_date = excluded.due_date, priority = excluded.priority;

-- ---------- Asset expenses ----------
insert into public.asset_expenses (asset_id, expense_type, amount, expense_date, source_type, created_by)
select a.id, e.expense_type, e.amount, e.expense_date, 'demo',
       (select id from auth.users where email = 'demo-system@avron360.internal')
from (values
  ('mri',    'Purchase', 48500000, (current_date - interval '2 years 3 months')::date),
  ('ct',     'Purchase', 26800000, (current_date - interval '1 year 8 months')::date),
  ('xray1',  'Purchase', 4200000,  (current_date - interval '2 years 1 months')::date),
  ('xray2',  'Purchase', 2450000,  (current_date - interval '3 years 5 months')::date),
  ('usg1',   'Purchase', 3850000,  (current_date - interval '1 year 2 months')::date),
  ('usg2',   'Purchase', 980000,   (current_date - interval '5 months')::date),
  ('mam',    'Purchase', 12500000, (current_date - interval '1 year 1 months')::date),
  ('cath',   'Purchase', 9600000,  (current_date - interval '1 year 6 months')::date),
  ('vent1',  'Purchase', 1850000,  (current_date - interval '1 year 4 months')::date),
  ('vent2',  'Purchase', 1720000,  (current_date - interval '2 years 2 months')::date),
  ('vent3',  'Purchase', 1350000,  (current_date - interval '8 months')::date),
  ('ane1',   'Purchase', 2950000,  (current_date - interval '1 year 9 months')::date),
  ('ane2',   'Purchase', 2150000,  (current_date - interval '3 years 3 months')::date),
  ('ott1',   'Purchase', 1450000,  (current_date - interval '2 years 8 months')::date),
  ('ott2',   'Purchase', 1450000,  (current_date - interval '2 years 8 months')::date),
  ('lap',    'Purchase', 8900000,  (current_date - interval '1 year 5 months')::date),
  ('dial',   'Purchase', 1150000,  (current_date - interval '1 year 7 months')::date),
  ('ana1',   'Purchase', 7600000,  (current_date - interval '1 year 5 months')::date),
  ('ana2',   'Purchase', 3200000,  (current_date - interval '1 year 2 months')::date),
  ('ana3',   'Purchase', 5400000,  (current_date - interval '2 years 3 months')::date),
  ('coag',   'Purchase', 1850000,  (current_date - interval '1 year 1 months')::date),
  ('srv1',   'Purchase', 1450000,  (current_date - interval '1 year 3 months')::date),
  ('srv2',   'Purchase', 680000,   (current_date - interval '1 year 3 months')::date),
  ('gen',    'Purchase', 2350000,  (current_date - interval '3 years 2 months')::date),
  ('mri',    'AMC/CMC', 3850000, (current_date - interval '3 months')::date),
  ('ct',     'AMC/CMC', 2150000, (current_date - interval '3 months')::date),
  ('mam',    'AMC/CMC', 640000,  (current_date - interval '5 months')::date),
  ('cath',   'AMC/CMC', 520000,  (current_date - interval '5 months')::date),
  ('ana1',   'AMC/CMC', 430000,  (current_date - interval '4 months')::date),
  ('ana3',   'AMC/CMC', 380000,  (current_date - interval '4 months')::date),
  ('lap',    'AMC/CMC', 290000,  (current_date - interval '5 months')::date),
  ('lift1',  'AMC/CMC', 85000,   (current_date - interval '6 months')::date),
  ('lift2',  'AMC/CMC', 78000,   (current_date - interval '6 months')::date),
  ('gen',    'Maintenance', 92000,  (current_date - interval '2 months')::date),
  ('hvac1',  'Maintenance', 145000, (current_date - interval '2 months')::date),
  ('hvac2',  'Maintenance', 118000, (current_date - interval '2 months')::date),
  ('chiller','Maintenance', 165000, (current_date - interval '3 months')::date),
  ('boiler', 'Maintenance', 74000,  (current_date - interval '2 months')::date),
  ('aut1',   'Maintenance', 48000,  (current_date - interval '2 months')::date),
  ('ups1',   'Maintenance', 35000,  (current_date - interval '3 months')::date),
  ('ups2',   'Maintenance', 128000, (current_date - interval '1 months')::date),
  ('dial',   'Maintenance', 26000,  (current_date - interval '1 months')::date),
  ('vent1',  'Maintenance', 18500,  (current_date - interval '1 months')::date),
  ('xray2',  'Maintenance', 34000,  (current_date - interval '1 months')::date),
  ('mri',    'Other', 320000,  (current_date - interval '8 months')::date),
  ('ct',     'Other', 240000,  (current_date - interval '8 months')::date),
  ('mam',    'Other', 96000,   (current_date - interval '8 months')::date),
  ('srv1',   'Other', 24000,   (current_date - interval '8 months')::date),
  ('mri',    'Calibration', 68000, (current_date - interval '3 months')::date),
  ('ct',     'Calibration', 54000, (current_date - interval '3 months')::date),
  ('usg1',   'Calibration', 18000, (current_date - interval '4 months')::date),
  ('mon1',   'Calibration', 6500,  (current_date - interval '2 months')::date),
  ('mon2',   'Calibration', 6500,  (current_date - interval '2 months')::date),
  ('ecg1',   'Calibration', 4200,  (current_date - interval '5 months')::date)
) as e(slug, expense_type, amount, expense_date)
join demo_seed_assets s on s.slug = e.slug
join public.assets a on a.serial_number = s.serial
where not exists (
  select 1 from public.asset_expenses ex
  where ex.asset_id = a.id and ex.expense_type = e.expense_type and ex.expense_date = e.expense_date
);

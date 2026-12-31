# Project memory

## Product intent & audience

- **AVRON 360** — Hospital Asset & Maintenance Intelligence Platform (PWA, Vite + React + Supabase), positioned as premium, enterprise-grade.
- Audience: hospital staff/admins; auth gateway (Employee vs Administrator flows), key-based registration, first-login password change; database-generated User IDs (e.g. `AVRON001`) work with existing login.
- Major modules now implemented: dashboard, assets, maintenance (work orders/preventive/corrective/schedules/expenses tabs), finance, facilities & departments, users & roles, audit logs, Reports & Downloads Centre at `/reports`.
- Demo environment: fictional facilities (AVG-001 Ahmedabad, ACH-002 Gandhinagar, ASD-003 Vadodara), 22 departments, 57 assets, 18 PM schedules, 10 work orders, 54 expense records — all DEMO-marked (serials `DEMO-`, WOs `DEMO-WO-`), attributed to a hidden non-signin service account, seeded idempotently.

## Brand personality & voice

- Professional, institutional, healthcare-operations tone; brand rendered as "AVRON 360"; Pixel Pioneer TechX credited in restrained placements only (login, About, footer, reports) — never repeated per-card/form.

## Visual design & UX direction

- Navy theme `#0b2447`; white backgrounds; light/dark mode across all screens.
- Collapsible sidebar with grouped nav sections: Overview, Asset Management, Maintenance, Inventory & Procurement, Financial Management, Administration.
- Module template: page heading + description, KPI summary cards, search + advanced filters, sortable/paginated data tables, status badges, CRUD actions with confirmation dialogs, loading/empty/error states.
- Dashboard: 8 KPI cards (total/active/under-maintenance/critical assets, pending work orders, upcoming PM, acquisition value, annual maintenance cost) + distribution/expenditure panels — all computed live from DB, never hardcoded.
- Export UX: per-module Export menu → PDF (branded header with logo, filters, totals, page numbers, footer), Excel (.xlsx styled headers + auto-filters), CSV, Print. `/reports` can generate any report and shows download history; all exports respect RLS/permissions.
- Brand assets (exact filenames for `/public`, never redraw/recolor): `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (logo ~62% safe zone, white bg), `apple-touch-icon.png` (180px), `favicon-32.png`, `favicon-64.png`, `avron360-logo.png` (transparent, 1200w), `avron360-logo-white.png` (1000w). Fallback image: `/IMG-20261111-WA0003.jpg` (also og:image). **Currently NO logo files uploaded** — nothing should reference them until they exist.
- `src/components/brand.tsx`: `AvronBrand`, `PartnerCredit`, `BrandFooter`, `AvronLogo({size})` (never crop/stretch).
- Auth pattern: desktop lg+ dark left panel with large logo in white rounded-2xl card; right side faint rotated watermark logo (opacity 0.07, 0.05 dark) behind blurred card, form z-10.
- Asset detail pages use structured tabs: Overview, Specifications, Financial Details, Maintenance History, Warranty & Insurance, Documents, Activity History.
- Icons from lucide-react; JSX + Tailwind + shadcn/ui stack only.

## Decisions, constraints & rationale

- PWA manifest: separate `any` and `maskable` icon entries; `start_url: /?source=pwa`, standalone, portrait-primary, theme `#0b2447`. Service worker cache bumped (e.g. `avron360-v2`) to purge old icons.
- No layout shift: images need intrinsic width/height or aspect-ratio; watermark must not reduce text contrast below AA. Branding-only edits must not touch app logic.
- Registration architecture (key-gated): `register-with-key` edge function (verify + register actions, key verified twice, constant-time comparison); roles assigned server-only; admin key max = Hospital Administrator. DB-backed rate limit (5 failed attempts/15 min → 429). Additive migration `0009_key_registration.sql` applied. Key lives only in React state. Anon key only in frontend.
- Edge functions `auth-login` and `register-with-key` deployed and active; obsolete first-admin endpoint removed. Failed profile update rolls back Auth user creation; audit/auth events logged.
- Login page registration link "Staff / Admin registration" → `/register`; logged-in users redirected to `/`. `src/services/registration.ts` wraps edge calls.
- Demo data safety: `is_demo` flag / demo tenant isolation, idempotent seed script, safe removal path without touching production records; never overwrite/delete production data.
- Hard restrictions honored: preserve stack, Supabase project, auth/accounts, roles, RLS, edge functions/RPCs, Super Admin access; no new Super Admin mechanism; no QR/barcodes; no static mockups; no hardcoded KPIs; no destructive DB changes.
- Modules with no DB tables yet (Inventory, Vendors, Procurement, Transfers, Disposal, Inspections) show explicit "records will appear here" states — no fake data.
- Report downloads: `recordDownload` wired into exports; download history tracked. CSV + branded print were the earlier base; PDF/Excel now implemented.

## Open questions & assumptions

- Pending user manual steps: set Supabase secrets `AVRON_STAFF_REGISTRATION_KEY` + `AVRON_ADMIN_REGISTRATION_KEY` (12+ chars, distinct); disable public email sign-up; upload logo files; hard refresh/reinstall PWA to see new icons.
- Acceptance tests for registration (403/429/account creation) not yet executed live — need real secrets first.
- og:image width/height — add 1000 width if ratio known, else skip.
- Natural next step: create DB tables for Inventory, Vendors, Procurement, Transfers, Disposal, Inspections and populate with demo data.
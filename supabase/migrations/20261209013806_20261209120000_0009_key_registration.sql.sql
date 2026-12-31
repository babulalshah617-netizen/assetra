/*
# Key-gated public registration hardening (0009)

1. New Tables
- `auth_events`: authentication event log (user_code text, event text, user_agent text, created_at timestamptz). Records `account_created` events from key-based self-registration. Append-only via trigger.
2. Modified Tables
- `registration_attempts` (already exists from foundation): id uuid pk, ip_hash text not null, kind text default 'registration', success boolean default false, created_at timestamptz default now(). Index on (ip_hash, created_at) for rate-limit queries. RLS enabled, no policies, anon/authenticated revoked — service-role only.
3. Security
- `auth_events`: RLS enabled; no policies; all privileges revoked from anon and authenticated; service_role only. Append-only audit trigger blocks updates and deletes.
- `registration_lookup()`: SECURITY DEFINER, search_path=public, returns only active facility (id, name) and department (id, name, facility_id) pairs; EXECUTE granted to anon only. No anon SELECT on facilities/departments.
4. Notes
- Fully idempotent: IF NOT EXISTS / drop-then-create policies and grants; safe to re-run.
- Rate limiting rules (5 failed attempts / 15 min / hashed IP) are enforced by the register-with-key edge function counting rows in registration_attempts; the table itself only stores the attempts.
*/

create table if not exists public.auth_events (
  id uuid primary key default gen_random_uuid(),
  user_code text,
  event text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists auth_events_user_code_idx on public.auth_events(user_code);

create table if not exists public.registration_attempts (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  kind text not null default 'registration',
  success boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists registration_attempts_ip_hash_created_at_idx
  on public.registration_attempts(ip_hash, created_at);

create or replace function public.block_auth_event_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'auth_events is append-only';
end;
$$;

drop trigger if exists auth_events_no_update on public.auth_events;
create trigger auth_events_no_update before update or delete on public.auth_events
  for each row execute function public.block_auth_event_mutation();

alter table public.auth_events enable row level security;
alter table public.registration_attempts enable row level security;

revoke all on public.auth_events from public, anon, authenticated;
revoke all on public.registration_attempts from public, anon, authenticated;
grant all on public.auth_events, public.registration_attempts to service_role;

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

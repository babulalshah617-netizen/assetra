begin;
alter table public.profiles add column if not exists approval_status text not null default 'approved' check (approval_status in ('pending','approved','rejected'));
create or replace function public.guard_approval() returns trigger language plpgsql set search_path=public as $$
begin
  if new.approval_status <> 'approved' and new.status = 'Active' then raise exception 'Account is not approved'; end if;
  return new;
end $$;
drop trigger if exists profiles_guard_approval on public.profiles;
create trigger profiles_guard_approval before insert or update on public.profiles for each row execute function public.guard_approval();
create or replace function public.review_admin_registration(p_user uuid, p_approve boolean) returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from profiles where id=auth.uid() and role='Super Admin' and status='Active') then raise exception 'Super Admin required'; end if;
  update profiles set approval_status=case when p_approve then 'approved' else 'rejected' end,
    status=case when p_approve then 'Active' else 'Suspended' end,
    role=case when p_approve then 'Hospital Administrator' else role end
  where id=p_user and approval_status='pending';
  if not found then raise exception 'No pending registration'; end if;
  insert into audit_logs(user_id,action,entity,entity_id,new_data) values(auth.uid(),case when p_approve then 'registration_approved' else 'registration_rejected' end,'profiles',p_user,jsonb_build_object('approved',p_approve));
end $$;
create or replace function public.reserve_registration_attempt(p_ip text) returns uuid language plpgsql security definer set search_path=public as $$
declare v uuid;
begin
  perform pg_advisory_xact_lock(hashtext('avron_registration'));
  if (select count(*) from registration_attempts where kind='registration' and not success and created_at>now()-interval '15 minutes' and ip_hash=p_ip)>=5
  or (select count(*) from registration_attempts where kind='registration' and not success and created_at>now()-interval '15 minutes')>=50 then return null; end if;
  insert into registration_attempts(ip_hash,kind,success) values(p_ip,'registration',false) returning id into v;
  return v;
end $$;
revoke all on function public.review_admin_registration(uuid,boolean), public.reserve_registration_attempt(text) from public, anon, authenticated;
grant execute on function public.review_admin_registration(uuid,boolean) to authenticated;
grant execute on function public.reserve_registration_attempt(text) to service_role;
commit;

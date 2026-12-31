begin;
alter table public.bootstrap_state add column if not exists completed boolean not null default false;
grant select, insert, update, delete on public.bootstrap_state to service_role;
create or replace function public.lock_bootstrap() returns trigger language plpgsql set search_path=public as $$
begin
  if old.completed and (tg_op='DELETE' or not new.completed) then raise exception 'Bootstrap is permanently closed'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists bootstrap_locked on public.bootstrap_state;
create trigger bootstrap_locked before update or delete on public.bootstrap_state for each row execute function public.lock_bootstrap();
create or replace function public.clear_must_change() returns trigger language plpgsql security definer set search_path=public as $$
begin update profiles set must_change_password=false where id=new.id; return new; end $$;
drop trigger if exists on_password_changed on auth.users;
create trigger on_password_changed after update of encrypted_password on auth.users for each row when (old.encrypted_password is distinct from new.encrypted_password) execute function public.clear_must_change();
commit;

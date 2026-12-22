-- Run after public.sql. Keep existing packs unclassified and prior review data intact.
begin;
alter table public.qf_pilot_packs add column if not exists game_name text not null default ''
  check (game_name in ('','鸣潮','崩坏：星穹铁道','绝区零','原神','蔚蓝档案'));
grant select(game_name) on public.qf_pilot_packs to anon,authenticated;
alter table public.qf_guest_owners add column if not exists removed_at timestamptz;
-- A single device may remove its own withdrawn history entry exactly once.
-- Retain the private audit trail for moderation and the original rate limits.
create or replace function public.qf_guest_forget(device text, pack uuid) returns boolean
language sql security definer set search_path='' as $$
  with gone as (
    update public.qf_guest_owners g set removed_at=now()
    from public.qf_pilot_packs p
    where g.pack_id=pack and g.device_hash=device and g.removed_at is null
      and p.id=g.pack_id and p.owner_id is null and p.state='withdrawn'
    returning g.pack_id
  ) select exists(select 1 from gone)
$$;
revoke all on function public.qf_guest_forget(text,uuid) from public,anon,authenticated;
grant execute on function public.qf_guest_forget(text,uuid) to service_role;
commit;
select has_column_privilege('anon','public.qf_pilot_packs','game_name','select') as game_visible,
       has_function_privilege('anon','public.qf_guest_forget(text,uuid)','execute') as direct_guest_removal,
       count(*) filter(where state='approved' and allow_guests) as visible_before_new_posts
from public.qf_pilot_packs;

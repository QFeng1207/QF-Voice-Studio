-- Apply to the existing invite-only schema in one transaction.
begin;
alter table public.qf_pilot_packs alter column owner_id drop not null;
alter table public.qf_pilot_packs add constraint qf_anonymous_consent check (owner_id is not null or allow_guests);
-- Only server-side handlers may read ownership proofs or create anonymous submissions.
create table public.qf_guest_owners (
  pack_id uuid primary key references public.qf_pilot_packs(id) on delete cascade,
  device_hash text not null check(device_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.qf_guest_owners enable row level security;
revoke all on public.qf_guest_owners from public,anon,authenticated;
grant select on public.qf_guest_owners to service_role;
grant select,update,delete on public.qf_pilot_packs to service_role;
grant select on public.qf_pilot_samples to service_role;
revoke select on public.qf_pilot_packs from anon;
grant select(id,role_name,author_name,version,state,created_at,allow_guests) on public.qf_pilot_packs to anon;
create or replace function public.qf_pilot_open_pack() returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  perform 1 from public.qf_pilot_packs where id=new.pack_id and (owner_id=auth.uid() or (owner_id is null and auth.role()='service_role')) and state='draft' for update;
  if not found then raise exception 'pack is not writable' using errcode='42501'; end if;
  if (select count(*) from public.qf_pilot_samples where pack_id=new.pack_id)>=3 then
    raise exception 'three samples maximum'; end if;
  return new;
end $$;

create or replace function public.qf_pilot_move(pack uuid, destination text) returns text
language plpgsql security definer set search_path = '' as $$
declare rec public.qf_pilot_packs; actor text;
begin
  select permission into actor from public.qf_pilot_members where user_id=auth.uid();
  select * into rec from public.qf_pilot_packs where id=pack for update;
  if actor='author' and rec.owner_id=auth.uid() and rec.state='draft' and destination='pending' then
    if not exists(select 1 from public.qf_pilot_samples where pack_id=pack) or exists(
      select 1 from public.qf_pilot_samples s where s.pack_id=pack and not exists (
        select 1 from storage.objects o where o.bucket_id='qf-voice-pilot'
          and o.name=pack::text || '/' || s.id::text || '.flac' and (o.metadata->>'size')::bigint=s.bytes
      )) then raise exception 'missing or incomplete audio' using errcode='23514'; end if;
  elsif actor='reviewer' and rec.owner_id is distinct from auth.uid() and rec.state='pending' and destination='approved' then
    null;
  elsif destination='withdrawn' and rec.state in ('pending','approved') and
        (actor='reviewer' or (actor='author' and rec.owner_id=auth.uid())) then
    null;
  else raise exception 'transition denied' using errcode='42501';
  end if;
  update public.qf_pilot_packs set state=destination where id=pack;
  return destination;
end $$;

create or replace function public.qf_guest_start(device text, title text, credit text, clips jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare pid uuid:=gen_random_uuid(); clip jsonb;
begin
  if jsonb_array_length(clips) not between 1 and 3 then raise exception 'invalid sample count'; end if;
  perform pg_advisory_xact_lock(71920621);
  if (select count(*) from public.qf_guest_owners where created_at>now()-interval '1 hour' and device_hash=device)>=5
     or (select count(*) from public.qf_guest_owners where created_at>now()-interval '1 hour')>=30
     or (select count(*) from public.qf_pilot_packs where state='pending' and owner_id is null)>=100
     or (select coalesce(sum(s.bytes),0) from public.qf_pilot_samples s
         join public.qf_pilot_packs p on p.id=s.pack_id where p.owner_id is null)
        + (select sum((v->>'bytes')::bigint) from jsonb_array_elements(clips) v)>200000000 then
    raise exception 'upload limit' using errcode='P0429';
  end if;
  insert into public.qf_pilot_packs(id,owner_id,role_name,author_name,consent,allow_guests)
     values(pid,null,title,credit,true,true);
  insert into public.qf_guest_owners(pack_id,device_hash) values(pid,device);
  for clip in select jsonb_array_elements(clips) loop
    insert into public.qf_pilot_samples(id,pack_id,label,transcript,sha256,bytes)
      values ((clip->>'id')::uuid,pid,clip->>'label',clip->>'transcript',clip->>'sha256',(clip->>'bytes')::int);
  end loop;
  return pid;
end $$;
revoke all on function public.qf_guest_start(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.qf_guest_start(text,text,text,jsonb) to service_role;
-- Existing and withdrawn entries stay private. Only newly approved submissions are public.
commit;
select count(*) as approved_public,has_function_privilege('anon','public.qf_guest_start(text,text,text,jsonb)','execute') as direct_guest_write,
  (select not public from storage.buckets where id='qf-voice-pilot') as bucket_private
  from public.qf_pilot_packs where state='approved' and allow_guests;

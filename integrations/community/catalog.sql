-- Curated artwork. Only approved opt-in packs have visible artwork.
begin;
create table public.qf_game_art (
 pack_id uuid primary key references public.qf_pilot_packs(id) on delete cascade,
 game text not null check (game in ('鸣潮','崩坏：星穹铁道','绝区零','原神','蔚蓝档案')),
 kind text not null check (kind in ('roster','story')),
 ext text not null check (ext in ('png','jpeg','webp')),
 sha256 text not null check (sha256=encode(pg_catalog.sha256(content),'hex')),
 nbytes integer not null check (nbytes between 1 and 3000000 and nbytes=octet_length(content)),
 content bytea not null
);
alter table public.qf_game_art enable row level security;
revoke all on public.qf_game_art from public,anon,authenticated;
grant select(pack_id,kind,ext,sha256,nbytes) on public.qf_game_art to anon,authenticated;
create policy qf_art_visible on public.qf_game_art for select to anon,authenticated using (
 exists(select 1 from public.qf_pilot_packs p where p.id=pack_id and p.allow_guests and p.state='approved' and p.game_name=game)
);
create policy qf_art_stage on public.qf_game_art for insert to authenticated with check (
 exists(select 1 from public.qf_pilot_packs p join public.qf_pilot_members m on p.owner_id=m.user_id
   where p.id=pack_id and p.owner_id=(select auth.uid()) and p.state='draft' and m.permission='author')
);
-- No directory lookup or bulk image column. Fetch just one public portrait at a time.
create function public.qf_game_portrait(pack uuid) returns bytea
language sql stable security definer set search_path='' as $$
 select a.content from public.qf_game_art a join public.qf_pilot_packs p on p.id=a.pack_id
 where p.id=pack and p.allow_guests and p.state='approved' and p.game_name=a.game
$$;
revoke all on function public.qf_game_portrait(uuid) from public;
grant execute on function public.qf_game_portrait(uuid) to anon,authenticated;
commit;
notify pgrst, 'reload schema';
select has_column_privilege('anon','public.qf_game_art','content','select') as can_list_blobs,
 has_table_privilege('anon','public.qf_game_art','insert') as can_add_art,
 has_function_privilege('anon','public.qf_game_portrait(uuid)','execute') as can_view_public_image;

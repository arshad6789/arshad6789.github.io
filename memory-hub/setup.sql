-- Memory Hub — run once in Supabase → SQL Editor → New query → Run

-- 1. Moments table: one row per photo, private to its owner
create table if not exists public.moments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null default '',
  note        text not null default '',
  category    text not null default 'everyday',
  place       text not null default '',
  taken_on    date not null default current_date,
  image_path  text not null,
  width       int  not null default 1,
  height      int  not null default 1,
  created_at  timestamptz not null default now()
);

create index if not exists moments_user_date on public.moments (user_id, taken_on desc);

alter table public.moments enable row level security;

drop policy if exists "moments: owner reads"   on public.moments;
drop policy if exists "moments: owner adds"    on public.moments;
drop policy if exists "moments: owner edits"   on public.moments;
drop policy if exists "moments: owner deletes" on public.moments;

create policy "moments: owner reads"   on public.moments for select to authenticated using ((select auth.uid()) = user_id);
create policy "moments: owner adds"    on public.moments for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "moments: owner edits"   on public.moments for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "moments: owner deletes" on public.moments for delete to authenticated using ((select auth.uid()) = user_id);

-- 2. Private photo bucket: each person can only touch files in their own folder (<user id>/...)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('moments', 'moments', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "photos: owner reads"   on storage.objects;
drop policy if exists "photos: owner adds"    on storage.objects;
drop policy if exists "photos: owner edits"   on storage.objects;
drop policy if exists "photos: owner deletes" on storage.objects;

create policy "photos: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'moments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: owner adds" on storage.objects for insert to authenticated
  with check (bucket_id = 'moments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: owner edits" on storage.objects for update to authenticated
  using (bucket_id = 'moments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'moments' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 3. Keep-awake heartbeat: a GitHub Action calls keep_alive() every 3 days so the
--    free project keeps seeing database activity and isn't paused for inactivity.
--    It only stamps a time; it can't read or change anyone's moments.
create table if not exists public.heartbeat (
  id        int primary key default 1 check (id = 1),
  pinged_at timestamptz not null default now()
);
insert into public.heartbeat (id) values (1) on conflict (id) do nothing;
alter table public.heartbeat enable row level security;   -- no policies: not readable through the API

create or replace function public.keep_alive()
returns timestamptz
language sql
security definer
set search_path = public
as $$
  update public.heartbeat set pinged_at = now() where id = 1 returning pinged_at;
$$;
revoke all on function public.keep_alive() from public;
grant execute on function public.keep_alive() to anon, authenticated;

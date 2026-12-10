-- The Memory Board — run once in Supabase → SQL Editor → New query → Run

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

create policy "moments: owner reads"   on public.moments for select to authenticated using (auth.uid() = user_id);
create policy "moments: owner adds"    on public.moments for insert to authenticated with check (auth.uid() = user_id);
create policy "moments: owner edits"   on public.moments for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "moments: owner deletes" on public.moments for delete to authenticated using (auth.uid() = user_id);

-- 2. Private photo bucket: each person can only touch files in their own folder (<user id>/...)
insert into storage.buckets (id, name, public)
values ('moments', 'moments', false)
on conflict (id) do nothing;

drop policy if exists "photos: owner reads"   on storage.objects;
drop policy if exists "photos: owner adds"    on storage.objects;
drop policy if exists "photos: owner edits"   on storage.objects;
drop policy if exists "photos: owner deletes" on storage.objects;

create policy "photos: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'moments' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: owner adds" on storage.objects for insert to authenticated
  with check (bucket_id = 'moments' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: owner edits" on storage.objects for update to authenticated
  using (bucket_id = 'moments' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'moments' and (storage.foldername(name))[1] = auth.uid()::text);

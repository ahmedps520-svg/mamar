-- Clips that players share to train Sync. Use a Supabase project of its own
-- for this, never one that also holds customers or orders.
create table public.sync_clips (
  id uuid primary key,
  created_at timestamptz not null default now(),
  player text not null, -- fingerprint of a random key, never a name
  consent text not null, -- which version of the question was answered
  agreed_at timestamptz not null, -- when it was answered with yes
  type text not null check (type in ('video/mp4', 'video/webm')),
  size integer not null,
  path text not null unique,
  details jsonb not null, -- song, level, blocks, steps and score
  status text not null default 'waiting' check (status in ('waiting', 'stored')),
  usable boolean, -- set while reviewing: false keeps a clip out of training
  note text
);
create index on public.sync_clips (player);
create index on public.sync_clips (created_at);

-- Only the function and the dashboard can read this. No rule means no access.
alter table public.sync_clips enable row level security;
revoke all on public.sync_clips from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sync-clips', 'sync-clips', false, 12000000, array['video/mp4', 'video/webm']);

-- Videos without an entry, for the daily cleanup.
create function public.sync_orphans(before timestamptz)
returns table (path text)
language sql
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'sync-clips'
    and o.created_at < before
    and not exists (select 1 from public.sync_clips c where c.path = o.name)
  limit 1000
$$;
revoke execute on function public.sync_orphans from public, anon, authenticated;
grant execute on function public.sync_orphans to service_role;

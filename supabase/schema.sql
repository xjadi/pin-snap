-- =====================================================================
-- Photo Pin Map — Supabase schema
-- Run this in the Supabase SQL editor.
-- =====================================================================

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Anonymous',
  avatar_url text not null default '',
  bio text default '',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Anyone can read profiles; users only update their own row.
create policy "profiles_read_all"
  on public.profiles for select
  using (true);

create policy "profiles_insert_self"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_self"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ---------- pins ----------
create table if not exists public.pins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade references public.profiles (id) on delete cascade,
  photo_url text not null,
  lat double precision not null,
  lng double precision not null,
  city text default '',
  country text default '',
  notes text default '',
  created_at timestamptz not null default now()
);

create index if not exists pins_user_id_idx on public.pins (user_id);
create index if not exists pins_created_at_idx on public.pins (created_at desc);

alter table public.pins enable row level security;

-- All pins are public (read) so the landing map can show them.
create policy "pins_read_all"
  on public.pins for select
  using (true);

-- Only the owner can create/update/delete a pin.
create policy "pins_insert_self"
  on public.pins for insert
  with check (auth.uid() = user_id);

create policy "pins_update_self"
  on public.pins for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "pins_delete_self"
  on public.pins for delete
  using (auth.uid() = user_id);

-- ---------- auto-create a profile row on signup ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      'Anonymous'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- Migration: optional pin fields — title, visited_at, tags
-- Run these in the Supabase SQL editor (safe to re-run).
-- =====================================================================
alter table public.pins
  add column if not exists title text;

alter table public.pins
  add column if not exists visited_at date;

alter table public.pins
  add column if not exists tags text;

-- =====================================================================
-- Migration: photo storage — Supabase Storage `pins` bucket
-- Photos live at pins/<userId>/<uuid>.<ext> (per-user folders for easy
-- cleanup). The app's API routes enforce ownership themselves (they
-- authenticate the user and derive the path from the authenticated id),
-- so these policies are OPTIONAL hardening for direct client access.
-- Safe to re-run.
-- =====================================================================
insert into storage.buckets (id, name, public)
  values ('pins', 'pins', true)
  on conflict (id) do nothing;

-- Optional: allow users to manage their own folder via the client SDK.
create policy "pin_uploads_owner"
  on storage.objects for insert
  with check (bucket_id = 'pins' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "pin_read_all"
  on storage.objects for select
  using (bucket_id = 'pins');

create policy "pin_delete_owner"
  on storage.objects for delete
  using (bucket_id = 'pins' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Migration: "Join Me" board posts & thread replies
-- Lets members post a city + schedule so others can join via replies
-- and view/filter Join Me posts on the map. Safe to re-run.
-- =====================================================================
create table if not exists public.join_me_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade references public.profiles (id) on delete cascade,
  title text not null,
  city text not null,
  country text not null default '',
  lat double precision not null,
  lng double precision not null,
  start_date date not null,
  end_date date,
  schedule_note text not null default '',
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists join_me_posts_user_id_idx on public.join_me_posts (user_id);
create index if not exists join_me_posts_start_date_idx on public.join_me_posts (start_date asc);
create index if not exists join_me_posts_created_at_idx on public.join_me_posts (created_at desc);

alter table public.join_me_posts enable row level security;

drop policy if exists "join_me_posts_read_all" on public.join_me_posts;
create policy "join_me_posts_read_all"
  on public.join_me_posts for select
  using (true);

drop policy if exists "join_me_posts_insert_self" on public.join_me_posts;
create policy "join_me_posts_insert_self"
  on public.join_me_posts for insert
  with check (auth.uid() = user_id);

drop policy if exists "join_me_posts_update_self" on public.join_me_posts;
create policy "join_me_posts_update_self"
  on public.join_me_posts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "join_me_posts_delete_self" on public.join_me_posts;
create policy "join_me_posts_delete_self"
  on public.join_me_posts for delete
  using (auth.uid() = user_id);

create table if not exists public.join_me_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.join_me_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade references public.profiles (id) on delete cascade,
  body text not null,
  intent text not null default 'reply' check (intent in ('join', 'reply')),
  created_at timestamptz not null default now()
);

create index if not exists join_me_replies_post_id_idx on public.join_me_replies (post_id, created_at asc);
create index if not exists join_me_replies_user_id_idx on public.join_me_replies (user_id);

alter table public.join_me_replies enable row level security;

drop policy if exists "join_me_replies_read_all" on public.join_me_replies;
create policy "join_me_replies_read_all"
  on public.join_me_replies for select
  using (true);

drop policy if exists "join_me_replies_insert_self" on public.join_me_replies;
create policy "join_me_replies_insert_self"
  on public.join_me_replies for insert
  with check (auth.uid() = user_id);

drop policy if exists "join_me_replies_update_self" on public.join_me_replies;
create policy "join_me_replies_update_self"
  on public.join_me_replies for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "join_me_replies_delete_self" on public.join_me_replies;
create policy "join_me_replies_delete_self"
  on public.join_me_replies for delete
  using (auth.uid() = user_id);

-- =====================================================================
-- Migration: "Hidden Gem" pins — member-only secret spots with tip tags
-- Members can flag a pin as a Hidden Gem and tag useful insider tips
-- (e.g. cash_only, low_crowd, pet_friendly, or custom tags).
-- RLS restricts Hidden Gems so only signed-in members can view them.
-- Safe to re-run.
-- =====================================================================
alter table public.pins
  add column if not exists is_hidden_gem boolean not null default false;

alter table public.pins
  add column if not exists gem_tips text[] not null default '{}';

create index if not exists pins_is_hidden_gem_idx on public.pins (is_hidden_gem);

drop policy if exists "pins_read_all" on public.pins;
create policy "pins_read_all"
  on public.pins for select
  using (not is_hidden_gem or auth.uid() is not null);

-- =====================================================================
-- Migration: Share Cost trips, Social Meetups & Live Trip Group Chat
-- Extends `join_me_posts` with cost-splitting, category, meetup vibe,
-- bill arrangement, welcome/safety tags, live presence, and instant-join
-- flags, and extends `join_me_replies` with spot counts & chat attachments.
-- Safe to re-run.
-- =====================================================================
alter table public.join_me_posts
  add column if not exists post_type text not null default 'meetup';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'join_me_posts_post_type_check'
  ) then
    alter table public.join_me_posts
      add constraint join_me_posts_post_type_check
      check (post_type in ('share_cost', 'meetup'));
  end if;
end $$;

alter table public.join_me_posts
  add column if not exists category text not null default '';

alter table public.join_me_posts
  add column if not exists total_cost numeric(12, 2);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'join_me_posts_total_cost_check'
  ) then
    alter table public.join_me_posts
      add constraint join_me_posts_total_cost_check
      check (total_cost is null or total_cost >= 0);
  end if;
end $$;

alter table public.join_me_posts
  add column if not exists currency text not null default 'THB';

alter table public.join_me_posts
  add column if not exists max_spots integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'join_me_posts_max_spots_check'
  ) then
    alter table public.join_me_posts
      add constraint join_me_posts_max_spots_check
      check (max_spots is null or (max_spots >= 2 and max_spots <= 100));
  end if;
end $$;

alter table public.join_me_posts
  add column if not exists meeting_point text not null default '';

alter table public.join_me_posts
  add column if not exists destination text not null default '';

alter table public.join_me_posts
  add column if not exists cost_tags text[] not null default '{}';

alter table public.join_me_posts
  add column if not exists vibe text not null default '';

alter table public.join_me_posts
  add column if not exists bill_style text not null default '';

alter table public.join_me_posts
  add column if not exists welcome_tags text[] not null default '{}';

alter table public.join_me_posts
  add column if not exists is_live_now boolean not null default false;

alter table public.join_me_posts
  add column if not exists instant_join boolean not null default true;

alter table public.join_me_posts
  add column if not exists live_chat_enabled boolean not null default true;

create index if not exists join_me_posts_post_type_idx on public.join_me_posts (post_type);
create index if not exists join_me_posts_is_live_now_idx on public.join_me_posts (is_live_now);

alter table public.join_me_replies
  add column if not exists spots_requested integer not null default 1;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'join_me_replies_spots_requested_check'
  ) then
    alter table public.join_me_replies
      add constraint join_me_replies_spots_requested_check
      check (spots_requested >= 1 and spots_requested <= 20);
  end if;
end $$;

alter table public.join_me_replies
  add column if not exists photo_url text not null default '';

alter table public.join_me_replies
  add column if not exists reply_kind text not null default 'message';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'join_me_replies_reply_kind_check'
  ) then
    alter table public.join_me_replies
      add constraint join_me_replies_reply_kind_check
      check (reply_kind in ('message', 'join_request', 'location', 'photo', 'split_poll', 'system'));
  end if;
end $$;

-- =====================================================================
-- Migration: Edit Profile Passport fields on `public.profiles`
-- Adds custom traveler ID / passport number, date of birth, nationality,
-- gender, travel interests, and other interests. Safe to re-run.
-- =====================================================================
alter table public.profiles
  add column if not exists custom_traveler_id text not null default '';

alter table public.profiles
  add column if not exists date_of_birth text not null default '';

alter table public.profiles
  add column if not exists nationality text not null default 'Thai';

alter table public.profiles
  add column if not exists gender text not null default 'men';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_gender_check'
  ) then
    alter table public.profiles
      add constraint profiles_gender_check
      check (gender in ('men', 'women', 'lgbtq', 'unspecified'));
  end if;
end $$;

alter table public.profiles
  add column if not exists travel_interests text[] not null default '{}';

alter table public.profiles
  add column if not exists other_interests text not null default '';

-- =====================================================================
-- Migration: Pinner social connections & friend requests
-- Lets travelers send, accept, and decline Pinner connection requests
-- from the Home feed and Pinners Directory. Safe to re-run.
-- =====================================================================
create table if not exists public.pinner_connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade references public.profiles (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> recipient_id),
  unique (requester_id, recipient_id)
);

create index if not exists pinner_connections_requester_status_idx
  on public.pinner_connections (requester_id, status);

create index if not exists pinner_connections_recipient_status_idx
  on public.pinner_connections (recipient_id, status);

alter table public.pinner_connections enable row level security;

drop policy if exists "pinner_connections_read_participants" on public.pinner_connections;
create policy "pinner_connections_read_participants"
  on public.pinner_connections for select
  using (auth.uid() = requester_id or auth.uid() = recipient_id);

drop policy if exists "pinner_connections_insert_requester" on public.pinner_connections;
create policy "pinner_connections_insert_requester"
  on public.pinner_connections for insert
  with check (auth.uid() = requester_id);

drop policy if exists "pinner_connections_update_participants" on public.pinner_connections;
create policy "pinner_connections_update_participants"
  on public.pinner_connections for update
  using (auth.uid() = requester_id or auth.uid() = recipient_id)
  with check (auth.uid() = requester_id or auth.uid() = recipient_id);

drop policy if exists "pinner_connections_delete_participants" on public.pinner_connections;
create policy "pinner_connections_delete_participants"
  on public.pinner_connections for delete
  using (auth.uid() = requester_id or auth.uid() = recipient_id);

-- =====================================================================
-- Migration: Saved Pinner Notes (`public.saved_pins`)
-- Lets signed-in travelers bookmark posts from other Pinners into
-- Inbox → Save Notes and optionally pin them to their personal map.
-- Safe to re-run.
-- =====================================================================
create table if not exists public.saved_pins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade references public.profiles (id) on delete cascade,
  pin_id uuid not null references public.pins (id) on delete cascade,
  saved_to_map boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, pin_id)
);

create index if not exists saved_pins_user_created_idx
  on public.saved_pins (user_id, created_at desc);

alter table public.saved_pins enable row level security;

drop policy if exists "saved_pins_select_owner" on public.saved_pins;
create policy "saved_pins_select_owner"
  on public.saved_pins for select
  using (auth.uid() = user_id);

drop policy if exists "saved_pins_insert_owner" on public.saved_pins;
create policy "saved_pins_insert_owner"
  on public.saved_pins for insert
  with check (auth.uid() = user_id);

drop policy if exists "saved_pins_update_owner" on public.saved_pins;
create policy "saved_pins_update_owner"
  on public.saved_pins for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "saved_pins_delete_owner" on public.saved_pins;
create policy "saved_pins_delete_owner"
  on public.saved_pins for delete
  using (auth.uid() = user_id);

-- =====================================================================
-- Migration: Direct Messages (`public.direct_messages`)
-- Powers Inbox All Mail, Replies, and Live Chat real-time messaging
-- between travelers. Safe to re-run.
-- =====================================================================
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade references public.profiles (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade references public.profiles (id) on delete cascade,
  subject text not null default '',
  body text not null,
  channel text not null default 'live_chat' check (channel in ('mail', 'reply', 'live_chat')),
  pin_id uuid references public.pins (id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index if not exists direct_messages_sender_created_idx
  on public.direct_messages (sender_id, created_at desc);

create index if not exists direct_messages_recipient_created_idx
  on public.direct_messages (recipient_id, created_at desc);

create index if not exists direct_messages_channel_created_idx
  on public.direct_messages (channel, created_at desc);

alter table public.direct_messages enable row level security;

drop policy if exists "direct_messages_read_participants" on public.direct_messages;
create policy "direct_messages_read_participants"
  on public.direct_messages for select
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "direct_messages_insert_sender" on public.direct_messages;
create policy "direct_messages_insert_sender"
  on public.direct_messages for insert
  with check (auth.uid() = sender_id);

drop policy if exists "direct_messages_update_participants" on public.direct_messages;
create policy "direct_messages_update_participants"
  on public.direct_messages for update
  using (auth.uid() = sender_id or auth.uid() = recipient_id)
  with check (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "direct_messages_delete_sender" on public.direct_messages;
create policy "direct_messages_delete_sender"
  on public.direct_messages for delete
  using (auth.uid() = sender_id);

do $$
begin
  alter publication supabase_realtime add table public.direct_messages;
exception when others then
  null;
end $$;

-- =====================================================================
-- Migration: Multi-photo pins (up to 5 photos per pin)
-- Keeps `photo_url` as the cover (first) photo for backward compatibility
-- and stores the full ordered list in `photo_urls`. Safe to re-run.
-- =====================================================================
alter table public.pins
  add column if not exists photo_urls text[] not null default '{}';

update public.pins
  set photo_urls = array[photo_url]
  where coalesce(array_length(photo_urls, 1), 0) = 0
    and photo_url is not null
    and photo_url <> '';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'pins_photo_urls_max_check'
  ) then
    alter table public.pins
      add constraint pins_photo_urls_max_check
      check (coalesce(array_length(photo_urls, 1), 0) <= 5);
  end if;
end $$;






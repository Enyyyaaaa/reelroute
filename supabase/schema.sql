-- ============================================================================
-- ReelRoute 智慧旅遊規劃平台 — Supabase PostgreSQL Schema
-- 請複製整份檔案到 Supabase Dashboard -> SQL Editor -> New Query 執行
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. 旅程房間表
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  title text not null,
  destination text not null,
  start_date date not null,
  end_date date not null,
  daily_start_time text not null default '09:30',
  daily_end_time text not null default '21:00',
  transport_mode text not null default 'transit'
    check (transport_mode in ('walking', 'driving', 'transit')),
  pace text not null default 'balanced'
    check (pace in ('relaxed', 'balanced', 'packed')),
  hotel_name text,
  hotel_lat double precision,
  hotel_lng double precision,
  created_at timestamptz not null default now()
);

create index if not exists idx_trips_room_code on public.trips (room_code);

-- 2. 旅伴成員與 IG 綁定表
create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  nickname text not null,
  ig_user_id text,
  is_active_for_ig boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_trip_members_trip_id on public.trip_members (trip_id);
create index if not exists idx_trip_members_ig_user_id on public.trip_members (ig_user_id);

-- 3. 多人共享景點池
create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null,
  category text not null default 'attraction'
    check (category in ('attraction', 'restaurant', 'cafe', 'shopping', 'hotel', 'other')),
  address text,
  lat double precision,
  lng double precision,
  geo_precision text not null default 'unlocated'
    check (geo_precision in ('exact', 'approximate', 'manual', 'unlocated')),
  opening_hours jsonb not null default '{}'::jsonb,
  closed_days text[] not null default '{}'::text[],
  stay_duration_mins integer not null default 90,
  highlights text not null default '',
  recommend_reason text not null default '',
  source_type text not null default 'web_manual'
    check (source_type in ('ig_reel', 'ig_post', 'threads', 'muse', 'web_manual')),
  source_url text,
  added_by text not null default '旅伴',
  must_go boolean not null default false,
  votes integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists idx_places_trip_id on public.places (trip_id);

-- 4. 景點留言討論表
create table if not exists public.place_comments (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  author_name text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_place_comments_place_id on public.place_comments (place_id);

-- 5. AI 產出與手動微調之每日行程表
create table if not exists public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  place_id uuid not null references public.places(id) on delete cascade,
  day_number integer not null check (day_number >= 1),
  sort_order integer not null check (sort_order >= 0),
  start_time text not null,
  end_time text not null,
  travel_mins_from_prev integer not null default 0,
  travel_km_from_prev double precision not null default 0,
  ai_note text not null default '',
  warnings jsonb not null default '[]'::jsonb,
  is_locked boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_itinerary_trip_day on public.itinerary_items (trip_id, day_number, sort_order);

-- 由於所有資料讀寫均透過 Next.js Server API Routes (使用 SUPABASE_SERVICE_ROLE_KEY) 進行，
-- 關閉前端直接未驗證存取即可保護資料安全（若開啟 RLS，service_role 仍可完整存取）。
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.places enable row level security;
alter table public.place_comments enable row level security;
alter table public.itinerary_items enable row level security;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- Database player mới cho bản Vercel. Catalog Minimon vẫn lấy từ Google Sheets.
create extension if not exists pgcrypto;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  player_id text not null unique check (player_id ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name text not null,
  password_salt text not null,
  password_hash text not null,
  gold integer not null default 300 check (gold >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.player_minimon (
  instance_id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  minimon_id text not null,
  level integer not null default 5 check (level between 1 and 50),
  experience integer not null default 0 check (experience >= 0),
  nickname text,
  state jsonb not null default '{}'::jsonb,
  acquired_at timestamptz not null default now()
);

create index if not exists player_minimon_owner_idx on public.player_minimon(player_id);

create table if not exists public.player_team (
  player_id uuid not null references public.players(id) on delete cascade,
  instance_id uuid not null references public.player_minimon(instance_id) on delete cascade,
  slot smallint not null check (slot between 1 and 6),
  primary key (player_id, slot),
  unique (player_id, instance_id)
);

create table if not exists public.player_sessions (
  token_hash text primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists player_sessions_expiry_idx on public.player_sessions(expires_at);

create table if not exists public.player_items (
  player_id uuid not null references public.players(id) on delete cascade,
  item_id text not null,
  quantity integer not null default 0 check (quantity >= 0),
  primary key (player_id, item_id)
);

create table if not exists public.dungeon_runs (
  run_id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  instance_id uuid not null references public.player_minimon(instance_id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  status text not null default 'Active',
  floor integer not null default 0,
  kills integer not null default 0,
  coins integer not null default 0 check (coins >= 0)
);

create index if not exists dungeon_runs_daily_idx on public.dungeon_runs(player_id, started_at);

alter table public.players enable row level security;
alter table public.player_sessions enable row level security;
alter table public.player_minimon enable row level security;
alter table public.player_team enable row level security;
alter table public.player_items enable row level security;
alter table public.dungeon_runs enable row level security;

-- API server dùng khóa Secret/service_role; RLS vẫn bật cho các vai trò client.
grant usage on schema public to service_role;
grant all privileges on table public.players, public.player_minimon, public.player_team,
  public.player_sessions, public.player_items, public.dungeon_runs to service_role;

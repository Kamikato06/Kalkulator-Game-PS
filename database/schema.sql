-- ==============================================================================
-- KazuGames PS4 Calculator — PostgreSQL Schema (Supabase / PostgreSQL 17)
-- ==============================================================================

-- 1. PS4 Games Catalog
create table if not exists public.games (
  id text primary key,
  no bigint not null,
  name text not null,
  size_gb double precision not null check (size_gb >= 0),
  display_size text not null,
  image_url text,
  genres jsonb not null default '[]'::jsonb,
  sort_order bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- For databases from before games had genres.
alter table public.games add column if not exists genres jsonb not null default '[]'::jsonb;

create index if not exists idx_games_sort_order on public.games (sort_order asc, no asc);
create index if not exists idx_games_no on public.games (no asc);

-- 2. External Harddisk Capacity Presets
create table if not exists public.harddisks (
  id text primary key,
  name text not null,
  capacity_gb double precision not null check (capacity_gb > 0),
  note text not null default '',
  sort_order bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_harddisks_sort_order on public.harddisks (sort_order asc, created_at asc);

-- 3. Customer Orders History
create table if not exists public.orders (
  id bigint generated always as identity primary key,
  order_id text not null,
  sender_name text not null,
  sender_phone text not null,
  harddisk text not null default '-',
  game_count double precision not null default 0,
  total_size_gb double precision not null default 0,
  method text not null default 'smtp',
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_order_id on public.orders (order_id);

-- 4. Admin Credentials (singleton row)
create table if not exists public.admin_config (
  id smallint primary key default 1 check (id = 1),
  salt text not null,
  hash text not null,
  token_version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Gmail SMTP Configuration (singleton row)
create table if not exists public.smtp_config (
  id smallint primary key default 1 check (id = 1),
  email text not null,
  app_password text not null,
  updated_at timestamptz not null default now()
);

-- 6. Application Settings (e.g. maintenance mode)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 7. Rate Limits & Brute-Force Lockouts
create table if not exists public.rate_limits (
  key text primary key,
  count bigint not null default 0,
  reset_at bigint not null default 0,
  locked_until bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- ==============================================================================
-- Row-Level Security (RLS) & Least-Privilege Grants
-- Backend connects over TLS with privileged DB role; lock down public Data API.
-- ==============================================================================

alter table public.games enable row level security;
alter table public.harddisks enable row level security;
alter table public.orders enable row level security;
alter table public.admin_config enable row level security;
alter table public.smtp_config enable row level security;
alter table public.app_settings enable row level security;
alter table public.rate_limits enable row level security;

-- Laravel's record of the migrations that ran. It doesn't exist when this file is run by hand.
alter table if exists public.migrations enable row level security;

-- The Data API roles exist only on Supabase, not on a plain PostgreSQL server.
do $$
begin
  if exists (select from pg_roles where rolname = 'anon')
    and exists (select from pg_roles where rolname = 'authenticated')
  then
    revoke all on table
      public.games,
      public.harddisks,
      public.orders,
      public.admin_config,
      public.smtp_config,
      public.app_settings,
      public.rate_limits
    from anon, authenticated;
  end if;
end
$$;

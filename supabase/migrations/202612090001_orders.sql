begin;
create table if not exists public.emlee_orders (
  request_id uuid primary key,
  order_code text not null unique,
  created_at timestamptz not null default now(),
  revision integer not null default 1,
  record jsonb not null
);
create index if not exists emlee_orders_created_idx on public.emlee_orders (created_at desc);
alter table public.emlee_orders enable row level security;
revoke all on public.emlee_orders from public, anon, authenticated;
grant select, insert, update on public.emlee_orders to service_role;
commit;

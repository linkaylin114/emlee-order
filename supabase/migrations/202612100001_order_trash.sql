-- To stop cleanup, run select cron.unschedule('emlee-expired-order-trash');
-- Roll back the application independently. Keep the column to preserve trash metadata.
begin;
alter table public.emlee_orders add column if not exists trashed_at timestamptz;
create index if not exists emlee_orders_trash_idx on public.emlee_orders (trashed_at)
  where trashed_at is not null;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.schedule(
  'emlee-expired-order-trash',
  '15 * * * *',
  $$delete from public.emlee_orders
    where trashed_at is not null and trashed_at <= now() - interval '30 days'$$
);
commit;

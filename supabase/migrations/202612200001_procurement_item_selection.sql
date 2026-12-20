begin;
alter table public.emlee_procurement_batches add column item_ids text[];

create function public.emlee_close_procurement_selection(p_orders jsonb, p_lines jsonb, p_closed_at timestamptz, p_item_ids text[])
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  batch public.emlee_procurement_batches;
  codes text[];
begin
  select array_agg(o.order_code order by o.order_code) into codes
  from (
    select orders.order_code
    from public.emlee_orders orders
    join jsonb_to_recordset(p_orders) as requested(order_code text, revision integer)
      on orders.order_code = requested.order_code and orders.revision = requested.revision
    where p_closed_at is not null or (orders.trashed_at is null and orders.record->>'order_status' = 'confirmed')
    order by orders.order_code
    for update of orders
  ) o;

  if codes is null or cardinality(codes) <> jsonb_array_length(p_orders) then
    raise exception 'Orders changed' using errcode = 'PT409';
  end if;

  if exists (
    select 1 from public.emlee_procurement_batches previous
    where previous.order_ids && codes
      and (previous.item_ids is null or p_item_ids is null or previous.item_ids && p_item_ids)
  ) then
    raise exception 'Items already grouped' using errcode = 'PT409';
  end if;

  insert into public.emlee_procurement_batches (order_ids, lines, closed_at, item_ids)
  values (codes, p_lines, coalesce(p_closed_at, now()), p_item_ids)
  returning * into batch;

  if p_item_ids is null then
    insert into public.emlee_procurement_batch_orders (order_code, batch_id)
      select unnest(codes), batch.id;
  end if;
  return to_jsonb(batch);
end;
$$;

revoke all on function public.emlee_close_procurement_selection(jsonb, jsonb, timestamptz, text[]) from public, anon, authenticated;
grant execute on function public.emlee_close_procurement_selection(jsonb, jsonb, timestamptz, text[]) to service_role;

-- Keep older callers from closing an order that has already been partially grouped.
create or replace function public.emlee_close_procurement_batch(p_orders jsonb, p_lines jsonb, p_closed_at timestamptz)
returns jsonb
language sql
set search_path = ''
as $$
  select public.emlee_close_procurement_selection(p_orders, p_lines, p_closed_at, null);
$$;
commit;

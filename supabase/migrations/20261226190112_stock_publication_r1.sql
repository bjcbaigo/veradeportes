-- Aditiva: no modifica datos anteriores. Las existencias no se infieren.
create table public.vd_inventory_r1 (
  product_id text primary key check (length(product_id) between 1 and 160),
  counts jsonb not null,
  paused boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.vd_inventory_events_r1 (
  request_id uuid primary key,
  product_id text not null references public.vd_inventory_r1(product_id),
  actor uuid not null,
  action text not null check (action in ('init','sale','restock','resume')),
  size text,
  quantity integer,
  counts_before jsonb not null,
  counts_after jsonb not null,
  created_at timestamptz not null default now()
);
create index vd_inventory_events_product_r1 on public.vd_inventory_events_r1(product_id,created_at desc);
alter table public.vd_inventory_r1 enable row level security;
alter table public.vd_inventory_events_r1 enable row level security;
revoke all on public.vd_inventory_r1, public.vd_inventory_events_r1 from public, anon, authenticated;
grant select, insert, update on public.vd_inventory_r1 to service_role;
grant select, insert on public.vd_inventory_events_r1 to service_role;

create function public.vd_stock_command_r1(
  p_id text, p_request uuid, p_actor uuid, p_action text,
  p_counts jsonb, p_size text, p_quantity integer
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  curr public.vd_inventory_r1%rowtype;
  previous public.vd_inventory_events_r1%rowtype;
  before_counts jsonb;
  before_n integer;
  total_n bigint;
begin
  if p_id is null or length(p_id) not between 1 and 160 or p_request is null or p_actor is null
     or p_action not in ('init','sale','restock','resume') then
    raise exception 'Movimiento inválido.';
  end if;
  -- Serializa inicialización y todos los movimientos del mismo producto, en todas las instancias.
  perform pg_advisory_xact_lock(hashtextextended(p_id, 0));
  select * into previous from public.vd_inventory_events_r1 where request_id=p_request;
  if found then
    if previous.product_id<>p_id or previous.actor<>p_actor or previous.action<>p_action
      or previous.size is distinct from p_size or previous.quantity is distinct from p_quantity
      or (p_action='init' and previous.counts_after is distinct from p_counts) then
      raise exception 'Identificador de movimiento reutilizado con otros datos.';
    end if;
    select * into curr from public.vd_inventory_r1 where product_id=p_id;
    return to_jsonb(curr);
  end if;
  select * into curr from public.vd_inventory_r1 where product_id=p_id for update;
  if p_action='init' then
    if found then return to_jsonb(curr); end if; -- nunca se sobrescribe el inventario existente
    if p_counts is null or jsonb_typeof(p_counts)<>'object' then raise exception 'Stock inválido.'; end if;
    if (select count(*) from jsonb_each(p_counts)) not between 1 and 100 or exists (
      select 1 from jsonb_each(p_counts) e
       where length(trim(e.key)) not between 1 and 24 or jsonb_typeof(e.value)<>'number'
          or e.value::text !~ '^[0-9]{1,6}$' or (e.value::text)::numeric > 100000
    ) then raise exception 'Cantidad inválida.'; end if;
    select coalesce(sum(value::text::bigint),0) into total_n from jsonb_each(p_counts);
    before_counts := '{}'::jsonb;
    insert into public.vd_inventory_r1(product_id,counts,paused) values(p_id,p_counts,total_n=0) returning * into curr;
  else
    if not found then raise exception 'Primero relevá el stock.'; end if;
    before_counts := curr.counts;
    if p_action in ('sale','restock') then
      if p_size is null or length(trim(p_size)) not between 1 and 24 or p_quantity is null or p_quantity not between 1 and 100000
         or not curr.counts ? p_size then raise exception 'Talle o cantidad inválidos.'; end if;
      before_n := coalesce((curr.counts->>p_size)::integer,0);
      if p_action='sale' and before_n < p_quantity then raise exception 'Stock insuficiente para registrar la venta.'; end if;
      if p_action='restock' and before_n+p_quantity > 100000 then raise exception 'Cantidad máxima excedida.'; end if;
      curr.counts := jsonb_set(curr.counts,array[p_size],to_jsonb(before_n+case when p_action='sale' then -p_quantity else p_quantity end));
    end if;
    select coalesce(sum(value::text::bigint),0) into total_n from jsonb_each(curr.counts);
    if p_action='resume' then
      if total_n=0 then raise exception 'No se puede reactivar sin stock.'; end if;
      curr.paused := false;
    elsif total_n=0 then curr.paused := true;
    end if;
    update public.vd_inventory_r1 set counts=curr.counts,paused=curr.paused,updated_at=now() where product_id=p_id returning * into curr;
  end if;
  insert into public.vd_inventory_events_r1(request_id,product_id,actor,action,size,quantity,counts_before,counts_after)
    values(p_request,p_id,p_actor,p_action,p_size,p_quantity,before_counts,curr.counts);
  return to_jsonb(curr);
end $$;
revoke all on function public.vd_stock_command_r1(text,uuid,uuid,text,jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.vd_stock_command_r1(text,uuid,uuid,text,jsonb,text,integer) to service_role;

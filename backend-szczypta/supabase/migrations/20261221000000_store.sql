-- Fresh Szczypta Ciepła project only.

do $$ begin if to_regclass('public.orders') is not null or to_regclass('public.products') is not null or exists(select 1 from storage.buckets where id in ('ebooks','product-images')) then raise exception 'An empty project is required'; end if; end $$;

-- 001_secure_store.sql

create extension if not exists pgcrypto;

do $$
begin
  create type public.order_status as enum ('new', 'confirmed', 'paid', 'shipped', 'cancelled');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role = 'admin') default 'admin',
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('SC-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8))),
  status public.order_status not null default 'new',
  customer_full_name text not null,
  customer_email text not null,
  customer_phone text not null,
  delivery_method text not null,
  delivery_address text not null,
  pickup_point text,
  notes text,
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  delivery_cost numeric(10, 2) not null check (delivery_cost >= 0),
  total numeric(10, 2) not null check (total >= 0),
  payment_method text not null check (payment_method = 'manual') default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_slug text not null,
  product_name text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0 and quantity <= 99),
  line_total numeric(10, 2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists order_items_order_id_idx on public.order_items (order_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
before update on public.orders
for each row
execute function public.set_updated_at();

alter table public.admin_profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Admins can read their own admin profile" on public.admin_profiles;
create policy "Admins can read their own admin profile"
on public.admin_profiles
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Admins can read orders" on public.orders;
create policy "Admins can read orders"
on public.orders
for select
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can update order status" on public.orders;
create policy "Admins can update order status"
on public.orders
for update
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can read order items" on public.order_items;
create policy "Admins can read order items"
on public.order_items
for select
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

-- 002_products_catalog.sql

create table if not exists public.products (
  sku text primary key default ('SC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))),
  slug text not null unique,
  name text not null,
  price numeric(10, 2) not null check (price >= 0),
  compare_at_price numeric(10, 2) check (compare_at_price is null or compare_at_price >= 0),
  category text not null,
  rating numeric(2, 1) not null default 0 check (rating >= 0 and rating <= 5),
  review_count integer not null default 0 check (review_count >= 0),
  description text not null,
  tag text,
  features text[] not null default '{}',
  is_active boolean not null default true,
  is_bundle boolean not null default false,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products
  alter column sku set default ('SC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)));

update public.products
set stock_quantity = 0
where stock_quantity is null;

alter table public.products
  alter column stock_quantity set default 0,
  alter column stock_quantity set not null;

create table if not exists public.product_bundle_items (
  bundle_sku text not null references public.products(sku) on delete cascade,
  component_sku text not null references public.products(sku) on delete restrict,
  quantity integer not null check (quantity > 0 and quantity <= 99),
  created_at timestamptz not null default now(),
  primary key (bundle_sku, component_sku),
  check (bundle_sku <> component_sku)
);

create index if not exists products_active_category_idx on public.products (is_active, category);
create index if not exists products_slug_idx on public.products (slug);
create index if not exists product_bundle_items_component_idx on public.product_bundle_items (component_sku);

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
before update on public.products
for each row
execute function public.set_updated_at();

alter table public.products enable row level security;
alter table public.product_bundle_items enable row level security;

drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products"
on public.products
for select
to anon, authenticated
using (
  is_active
  or exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can insert products" on public.products;
create policy "Admins can insert products"
on public.products
for insert
to authenticated
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can update products" on public.products;
create policy "Admins can update products"
on public.products
for update
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can delete products" on public.products;
create policy "Admins can delete products"
on public.products
for delete
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Public can read active bundle items" on public.product_bundle_items;
create policy "Public can read active bundle items"
on public.product_bundle_items
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.products bundle
    where bundle.sku = bundle_sku
      and bundle.is_active
  )
  or exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can manage bundle items" on public.product_bundle_items;
create policy "Admins can manage bundle items"
on public.product_bundle_items
for all
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

-- 003_discount_codes.sql

create table if not exists public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  percent integer not null check (percent >= 0 and percent <= 100),
  scope_type text not null default 'all' check (scope_type in ('all', 'category', 'product')),
  scope_value text,
  time_mode text not null default 'permanent' check (time_mode in ('permanent', 'scheduled', 'recurring')),
  starts_at timestamptz,
  ends_at timestamptz,
  weekdays integer[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (scope_type = 'all' and scope_value is null)
    or (scope_type in ('category', 'product') and scope_value is not null)
  ),
  check (
    time_mode <> 'scheduled'
    or (starts_at is not null and ends_at is not null and starts_at < ends_at)
  ),
  check (
    time_mode <> 'recurring'
    or (
      array_length(weekdays, 1) is not null
      and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]
    )
  )
);

alter table public.discount_codes
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists code text,
  add column if not exists percent integer,
  add column if not exists scope_type text default 'all',
  add column if not exists scope_value text,
  add column if not exists time_mode text default 'permanent',
  add column if not exists starts_at timestamptz,
  add column if not exists ends_at timestamptz,
  add column if not exists weekdays integer[] not null default '{}',
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  alter table public.discount_codes
    drop constraint if exists discount_codes_percent_check;
  alter table public.discount_codes
    add constraint discount_codes_percent_check check (percent >= 0 and percent <= 100);
end $$;

create unique index if not exists discount_codes_code_idx on public.discount_codes (code);
create index if not exists discount_codes_active_idx on public.discount_codes (is_active, code);

drop trigger if exists discount_codes_set_updated_at on public.discount_codes;
create trigger discount_codes_set_updated_at
before update on public.discount_codes
for each row
execute function public.set_updated_at();

alter table public.discount_codes enable row level security;

drop policy if exists "Admins can read discount codes" on public.discount_codes;
create policy "Admins can read discount codes"
on public.discount_codes
for select
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can insert discount codes" on public.discount_codes;
create policy "Admins can insert discount codes"
on public.discount_codes
for insert
to authenticated
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can update discount codes" on public.discount_codes;
create policy "Admins can update discount codes"
on public.discount_codes
for update
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can delete discount codes" on public.discount_codes;
create policy "Admins can delete discount codes"
on public.discount_codes
for delete
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

alter table public.orders
  add column if not exists discount_code text,
  add column if not exists discount_total numeric(10, 2) not null default 0 check (discount_total >= 0);

-- 004_product_images_categories_import.sql

create table if not exists public.product_categories (
  name text primary key,
  created_at timestamptz not null default now()
);



insert into public.product_categories (name)
select distinct category
from public.products
where category is not null
on conflict (name) do nothing;

alter table public.products
  drop constraint if exists products_category_check,
  add column if not exists image_url text;

create index if not exists products_category_idx on public.products (category);

alter table public.product_categories enable row level security;

drop policy if exists "Public can read product categories" on public.product_categories;
create policy "Public can read product categories"
on public.product_categories
for select
to anon, authenticated
using (true);

drop policy if exists "Admins can manage product categories" on public.product_categories;
create policy "Admins can manage product categories"
on public.product_categories
for all
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set
  public = excluded.public;

-- 006_create_order_with_stock.sql

drop function if exists public.create_order_with_stock(jsonb, jsonb);

create or replace function public.create_order_with_stock(
  p_order jsonb,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_number text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  item_record record;
  inserted_order_id uuid;
  inserted_order_number text;
  inserted_created_at timestamptz;
  available_stock integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ORDER_HAS_NO_ITEMS' using errcode = 'P0001';
  end if;

  insert into public.orders as inserted_order (
    order_number,
    customer_full_name,
    customer_email,
    customer_phone,
    delivery_method,
    delivery_address,
    pickup_point,
    notes,
    subtotal,
    discount_code,
    discount_total,
    delivery_cost,
    total,
    payment_method,
    status
  ) values (
    p_order->>'order_number',
    p_order->>'customer_full_name',
    p_order->>'customer_email',
    p_order->>'customer_phone',
    p_order->>'delivery_method',
    p_order->>'delivery_address',
    nullif(p_order->>'pickup_point', ''),
    nullif(p_order->>'notes', ''),
    (p_order->>'subtotal')::numeric,
    nullif(p_order->>'discount_code', ''),
    coalesce((p_order->>'discount_total')::numeric, 0),
    (p_order->>'delivery_cost')::numeric,
    (p_order->>'total')::numeric,
    'manual',
    'new'::public.order_status
  )
  returning
    inserted_order.id,
    inserted_order.order_number,
    inserted_order.created_at
  into inserted_order_id, inserted_order_number, inserted_created_at;

  for item_record in
    select *
    from jsonb_to_recordset(p_items) as item(
      product_slug text,
      product_name text,
      unit_price numeric,
      quantity integer,
      line_total numeric
    )
  loop
    if item_record.quantity is null or item_record.quantity <= 0 then
      raise exception 'ORDER_INVALID_ITEM_QUANTITY' using errcode = 'P0001';
    end if;

    update public.products
    set stock_quantity = stock_quantity - item_record.quantity
    where slug = item_record.product_slug
      and is_active = true
      and stock_quantity >= item_record.quantity;

    if not found then
      select stock_quantity
      into available_stock
      from public.products
      where slug = item_record.product_slug
      for update;

      raise exception 'ORDER_INSUFFICIENT_STOCK'
        using
          errcode = 'P0001',
          detail = jsonb_build_object(
            'slug', item_record.product_slug,
            'requested', item_record.quantity,
            'available', coalesce(available_stock, 0)
          )::text;
    end if;

    insert into public.order_items (
      order_id,
      product_slug,
      product_name,
      unit_price,
      quantity,
      line_total
    ) values (
      inserted_order_id,
      item_record.product_slug,
      item_record.product_name,
      item_record.unit_price,
      item_record.quantity,
      item_record.line_total
    );
  end loop;

  order_id := inserted_order_id;
  order_number := inserted_order_number;
  created_at := inserted_created_at;
  return next;
end;
$$;

revoke all on function public.create_order_with_stock(jsonb, jsonb) from public;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from anon;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from authenticated;
grant execute on function public.create_order_with_stock(jsonb, jsonb) to service_role;

-- 007_stripe_checkout.sql

alter table public.orders
  add column if not exists stripe_checkout_session_id text,
  add column if not exists stripe_payment_intent_id text,
  add column if not exists paid_at timestamptz;

alter table public.orders
  drop constraint if exists orders_payment_method_check;

alter table public.orders
  add constraint orders_payment_method_check
  check (payment_method in ('manual', 'stripe'));

create unique index if not exists orders_stripe_checkout_session_id_idx
on public.orders (stripe_checkout_session_id)
where stripe_checkout_session_id is not null;

create index if not exists orders_stripe_payment_intent_id_idx
on public.orders (stripe_payment_intent_id)
where stripe_payment_intent_id is not null;

create or replace function public.create_order_with_stock(
  p_order jsonb,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_number text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  item_record record;
  inserted_order_id uuid;
  inserted_order_number text;
  inserted_created_at timestamptz;
  available_stock integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ORDER_HAS_NO_ITEMS' using errcode = 'P0001';
  end if;

  insert into public.orders as inserted_order (
    order_number,
    customer_full_name,
    customer_email,
    customer_phone,
    delivery_method,
    delivery_address,
    pickup_point,
    notes,
    subtotal,
    discount_code,
    discount_total,
    delivery_cost,
    total,
    payment_method,
    status
  ) values (
    p_order->>'order_number',
    p_order->>'customer_full_name',
    p_order->>'customer_email',
    p_order->>'customer_phone',
    p_order->>'delivery_method',
    p_order->>'delivery_address',
    nullif(p_order->>'pickup_point', ''),
    nullif(p_order->>'notes', ''),
    (p_order->>'subtotal')::numeric,
    nullif(p_order->>'discount_code', ''),
    coalesce((p_order->>'discount_total')::numeric, 0),
    (p_order->>'delivery_cost')::numeric,
    (p_order->>'total')::numeric,
    coalesce(nullif(p_order->>'payment_method', ''), 'manual'),
    'new'::public.order_status
  )
  returning
    inserted_order.id,
    inserted_order.order_number,
    inserted_order.created_at
  into inserted_order_id, inserted_order_number, inserted_created_at;

  for item_record in
    select *
    from jsonb_to_recordset(p_items) as item(
      product_slug text,
      product_name text,
      unit_price numeric,
      quantity integer,
      line_total numeric
    )
  loop
    if item_record.quantity is null or item_record.quantity <= 0 then
      raise exception 'ORDER_INVALID_ITEM_QUANTITY' using errcode = 'P0001';
    end if;

    update public.products
    set stock_quantity = stock_quantity - item_record.quantity
    where slug = item_record.product_slug
      and is_active = true
      and stock_quantity >= item_record.quantity;

    if not found then
      select stock_quantity
      into available_stock
      from public.products
      where slug = item_record.product_slug
      for update;

      raise exception 'ORDER_INSUFFICIENT_STOCK'
        using
          errcode = 'P0001',
          detail = jsonb_build_object(
            'slug', item_record.product_slug,
            'requested', item_record.quantity,
            'available', coalesce(available_stock, 0)
          )::text;
    end if;

    insert into public.order_items (
      order_id,
      product_slug,
      product_name,
      unit_price,
      quantity,
      line_total
    ) values (
      inserted_order_id,
      item_record.product_slug,
      item_record.product_name,
      item_record.unit_price,
      item_record.quantity,
      item_record.line_total
    );
  end loop;

  order_id := inserted_order_id;
  order_number := inserted_order_number;
  created_at := inserted_created_at;
  return next;
end;
$$;

revoke all on function public.create_order_with_stock(jsonb, jsonb) from public;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from anon;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from authenticated;
grant execute on function public.create_order_with_stock(jsonb, jsonb) to service_role;

-- 008_cancel_order_restore_stock.sql

alter table public.orders
  add column if not exists stock_restored_at timestamptz;

create or replace function public.cancel_order_and_restore_stock(
  p_order_id uuid default null,
  p_checkout_session_id text default null
)
returns table (
  order_id uuid,
  status public.order_status,
  stock_restored_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order public.orders%rowtype;
begin
  if p_order_id is null and p_checkout_session_id is null then
    raise exception 'ORDER_CANCEL_TARGET_REQUIRED' using errcode = 'P0001';
  end if;

  select *
  into target_order
  from public.orders
  where
    (p_order_id is not null and id = p_order_id)
    or (
      p_checkout_session_id is not null
      and stripe_checkout_session_id = p_checkout_session_id
    )
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if target_order.status in ('paid', 'shipped') then
    raise exception 'ORDER_CANNOT_RESTORE_PAID_STOCK' using errcode = 'P0001';
  end if;

  if target_order.stock_restored_at is null then
    update public.products as product
    set stock_quantity = product.stock_quantity + restored.quantity
    from (
      select product_slug, sum(quantity)::integer as quantity
      from public.order_items
      where order_id = target_order.id
      group by product_slug
    ) as restored
    where product.slug = restored.product_slug;
  end if;

  update public.orders
  set
    status = 'cancelled'::public.order_status,
    stock_restored_at = coalesce(public.orders.stock_restored_at, now())
  where id = target_order.id
  returning
    public.orders.id,
    public.orders.status,
    public.orders.stock_restored_at
  into order_id, status, stock_restored_at;

  return next;
end;
$$;

revoke all on function public.cancel_order_and_restore_stock(uuid, text) from public;
revoke all on function public.cancel_order_and_restore_stock(uuid, text) from anon;
revoke all on function public.cancel_order_and_restore_stock(uuid, text) from authenticated;
grant execute on function public.cancel_order_and_restore_stock(uuid, text) to service_role;

-- 009_order_email_timestamps.sql

alter table public.orders
  add column if not exists customer_email_sent_at timestamptz,
  add column if not exists admin_email_sent_at timestamptz;

-- 010_order_shipping_tracking.sql

alter table public.orders
  add column if not exists shipping_carrier text,
  add column if not exists tracking_number text,
  add column if not exists tracking_url text,
  add column if not exists shipped_at timestamptz,
  add column if not exists shipping_email_sent_at timestamptz;

create index if not exists orders_shipped_at_idx
on public.orders (shipped_at desc)
where shipped_at is not null;

-- 011_order_events.sql

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  event_type text not null check (
    event_type in (
      'status_changed',
      'payment_paid',
      'payment_failed',
      'checkout_expired',
      'stock_restored',
      'tracking_updated',
      'email_sent'
    )
  ),
  from_status public.order_status,
  to_status public.order_status,
  actor_type text not null check (actor_type in ('admin', 'stripe', 'system')),
  actor_id text,
  message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists order_events_order_created_idx
on public.order_events (order_id, created_at desc);

alter table public.order_events enable row level security;

drop policy if exists "Admins can read order events" on public.order_events;
create policy "Admins can read order events"
on public.order_events
for select
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

-- 012_delivery_address_fields.sql

alter table public.orders
  add column if not exists delivery_city text,
  add column if not exists delivery_street text,
  add column if not exists delivery_building_number text,
  add column if not exists delivery_postal_code text,
  add column if not exists delivery_country text not null default 'Polska';

alter table public.orders
  drop constraint if exists orders_delivery_country_check,
  add constraint orders_delivery_country_check
  check (delivery_country = 'Polska');

alter table public.orders
  drop constraint if exists orders_delivery_postal_code_check,
  add constraint orders_delivery_postal_code_check
  check (
    delivery_postal_code is null
    or delivery_postal_code ~ '^[0-9]{2}-[0-9]{3}$'
  );

create or replace function public.create_order_with_stock(
  p_order jsonb,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_number text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  item_record record;
  inserted_order_id uuid;
  inserted_order_number text;
  inserted_created_at timestamptz;
  available_stock integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ORDER_HAS_NO_ITEMS' using errcode = 'P0001';
  end if;

  insert into public.orders as inserted_order (
    order_number,
    customer_full_name,
    customer_email,
    customer_phone,
    delivery_method,
    delivery_address,
    delivery_city,
    delivery_street,
    delivery_building_number,
    delivery_postal_code,
    delivery_country,
    pickup_point,
    notes,
    subtotal,
    discount_code,
    discount_total,
    delivery_cost,
    total,
    payment_method,
    status
  ) values (
    p_order->>'order_number',
    p_order->>'customer_full_name',
    p_order->>'customer_email',
    p_order->>'customer_phone',
    p_order->>'delivery_method',
    p_order->>'delivery_address',
    nullif(p_order->>'delivery_city', ''),
    nullif(p_order->>'delivery_street', ''),
    nullif(p_order->>'delivery_building_number', ''),
    nullif(p_order->>'delivery_postal_code', ''),
    coalesce(nullif(p_order->>'delivery_country', ''), 'Polska'),
    nullif(p_order->>'pickup_point', ''),
    nullif(p_order->>'notes', ''),
    (p_order->>'subtotal')::numeric,
    nullif(p_order->>'discount_code', ''),
    coalesce((p_order->>'discount_total')::numeric, 0),
    (p_order->>'delivery_cost')::numeric,
    (p_order->>'total')::numeric,
    coalesce(nullif(p_order->>'payment_method', ''), 'manual'),
    'new'::public.order_status
  )
  returning
    inserted_order.id,
    inserted_order.order_number,
    inserted_order.created_at
  into inserted_order_id, inserted_order_number, inserted_created_at;

  for item_record in
    select *
    from jsonb_to_recordset(p_items) as item(
      product_slug text,
      product_name text,
      unit_price numeric,
      quantity integer,
      line_total numeric
    )
  loop
    if item_record.quantity is null or item_record.quantity <= 0 then
      raise exception 'ORDER_INVALID_ITEM_QUANTITY' using errcode = 'P0001';
    end if;

    update public.products
    set stock_quantity = stock_quantity - item_record.quantity
    where slug = item_record.product_slug
      and is_active = true
      and stock_quantity >= item_record.quantity;

    if not found then
      select stock_quantity
      into available_stock
      from public.products
      where slug = item_record.product_slug
      for update;

      raise exception 'ORDER_INSUFFICIENT_STOCK'
        using
          errcode = 'P0001',
          detail = jsonb_build_object(
            'slug', item_record.product_slug,
            'requested', item_record.quantity,
            'available', coalesce(available_stock, 0)
          )::text;
    end if;

    insert into public.order_items (
      order_id,
      product_slug,
      product_name,
      unit_price,
      quantity,
      line_total
    ) values (
      inserted_order_id,
      item_record.product_slug,
      item_record.product_name,
      item_record.unit_price,
      item_record.quantity,
      item_record.line_total
    );
  end loop;

  order_id := inserted_order_id;
  order_number := inserted_order_number;
  created_at := inserted_created_at;
  return next;
end;
$$;

revoke all on function public.create_order_with_stock(jsonb, jsonb) from public;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from anon;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from authenticated;
grant execute on function public.create_order_with_stock(jsonb, jsonb) to service_role;

-- 013_order_refunds.sql

alter table public.orders
  add column if not exists stripe_refund_id text,
  add column if not exists refunded_at timestamptz,
  add column if not exists refund_reason text,
  add column if not exists refund_email_sent_at timestamptz;

create unique index if not exists orders_stripe_refund_id_idx
on public.orders (stripe_refund_id)
where stripe_refund_id is not null;

alter table public.order_events
  drop constraint if exists order_events_event_type_check,
  add constraint order_events_event_type_check
  check (
    event_type in (
      'status_changed',
      'payment_paid',
      'payment_failed',
      'checkout_expired',
      'stock_restored',
      'tracking_updated',
      'email_sent',
      'refund_created'
    )
  );

create or replace function public.cancel_paid_order_after_refund(
  p_order_id uuid,
  p_refund_id text,
  p_refund_reason text default null
)
returns table (
  order_id uuid,
  status public.order_status,
  stock_restored_at timestamptz,
  stripe_refund_id text,
  refunded_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order public.orders%rowtype;
begin
  if p_order_id is null then
    raise exception 'ORDER_CANCEL_TARGET_REQUIRED' using errcode = 'P0001';
  end if;

  select *
  into target_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if target_order.status = 'shipped' then
    raise exception 'ORDER_CANNOT_REFUND_SHIPPED' using errcode = 'P0001';
  end if;

  if target_order.status = 'cancelled' then
    if target_order.stripe_refund_id is not null then
      order_id := target_order.id;
      status := target_order.status;
      stock_restored_at := target_order.stock_restored_at;
      stripe_refund_id := target_order.stripe_refund_id;
      refunded_at := target_order.refunded_at;
      return next;
      return;
    end if;

    raise exception 'ORDER_ALREADY_CANCELLED' using errcode = 'P0001';
  end if;

  if target_order.status <> 'paid' then
    raise exception 'ORDER_NOT_PAID' using errcode = 'P0001';
  end if;

  if target_order.stock_restored_at is null then
    update public.products as product
    set stock_quantity = product.stock_quantity + restored.quantity
    from (
      select product_slug, sum(quantity)::integer as quantity
      from public.order_items
      where order_id = target_order.id
      group by product_slug
    ) as restored
    where product.slug = restored.product_slug;
  end if;

  update public.orders
  set
    status = 'cancelled'::public.order_status,
    stock_restored_at = coalesce(public.orders.stock_restored_at, now()),
    stripe_refund_id = coalesce(public.orders.stripe_refund_id, nullif(p_refund_id, '')),
    refunded_at = coalesce(public.orders.refunded_at, now()),
    refund_reason = nullif(p_refund_reason, '')
  where id = target_order.id
  returning
    public.orders.id,
    public.orders.status,
    public.orders.stock_restored_at,
    public.orders.stripe_refund_id,
    public.orders.refunded_at
  into order_id, status, stock_restored_at, stripe_refund_id, refunded_at;

  return next;
end;
$$;

revoke all on function public.cancel_paid_order_after_refund(uuid, text, text) from public;
revoke all on function public.cancel_paid_order_after_refund(uuid, text, text) from anon;
revoke all on function public.cancel_paid_order_after_refund(uuid, text, text) from authenticated;
grant execute on function public.cancel_paid_order_after_refund(uuid, text, text) to service_role;

-- 014_return_cases.sql

create table if not exists public.return_cases (
  id uuid primary key default gen_random_uuid(),
  case_number text not null unique default ('RET-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8))),
  order_id uuid not null references public.orders(id) on delete cascade,
  case_type text not null check (case_type in ('return', 'claim', 'exchange')),
  status text not null default 'reported' check (
    status in (
      'reported',
      'awaiting_package',
      'package_received',
      'accepted',
      'rejected',
      'closed'
    )
  ),
  customer_message text,
  admin_notes text,
  requested_refund_amount numeric(10, 2) not null default 0 check (requested_refund_amount >= 0),
  approved_refund_amount numeric(10, 2) not null default 0 check (approved_refund_amount >= 0),
  stripe_refund_id text,
  refunded_at timestamptz,
  stock_processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.return_case_items (
  id uuid primary key default gen_random_uuid(),
  return_case_id uuid not null references public.return_cases(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id) on delete restrict,
  product_slug text not null,
  product_name text not null,
  quantity integer not null check (quantity > 0 and quantity <= 99),
  restock_action text not null default 'pending' check (restock_action in ('pending', 'restock', 'discard')),
  condition_note text,
  restocked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (return_case_id, order_item_id)
);

create index if not exists return_cases_order_created_idx
on public.return_cases (order_id, created_at desc);

create index if not exists return_cases_status_created_idx
on public.return_cases (status, created_at desc);

create index if not exists return_case_items_case_idx
on public.return_case_items (return_case_id);

create unique index if not exists return_case_items_order_item_open_idx
on public.return_case_items (order_item_id);

drop trigger if exists return_cases_set_updated_at on public.return_cases;
create trigger return_cases_set_updated_at
before update on public.return_cases
for each row
execute function public.set_updated_at();

alter table public.order_events
  drop constraint if exists order_events_event_type_check,
  add constraint order_events_event_type_check
  check (
    event_type in (
      'status_changed',
      'payment_paid',
      'payment_failed',
      'checkout_expired',
      'stock_restored',
      'tracking_updated',
      'email_sent',
      'refund_created',
      'return_case_created',
      'return_case_updated',
      'return_case_closed'
    )
  );

alter table public.return_cases enable row level security;
alter table public.return_case_items enable row level security;

drop policy if exists "Admins can manage return cases" on public.return_cases;
create policy "Admins can manage return cases"
on public.return_cases
for all
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

drop policy if exists "Admins can manage return case items" on public.return_case_items;
create policy "Admins can manage return case items"
on public.return_case_items
for all
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

create or replace function public.complete_return_case(
  p_return_case_id uuid,
  p_refund_id text default null,
  p_refund_amount numeric default 0
)
returns table (
  return_case_id uuid,
  status text,
  stock_processed_at timestamptz,
  stripe_refund_id text,
  refunded_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  target_case public.return_cases%rowtype;
begin
  if p_return_case_id is null then
    raise exception 'RETURN_CASE_REQUIRED' using errcode = 'P0001';
  end if;

  select *
  into target_case
  from public.return_cases
  where id = p_return_case_id
  for update;

  if not found then
    raise exception 'RETURN_CASE_NOT_FOUND' using errcode = 'P0001';
  end if;

  if target_case.status = 'closed' then
    return_case_id := target_case.id;
    status := target_case.status;
    stock_processed_at := target_case.stock_processed_at;
    stripe_refund_id := target_case.stripe_refund_id;
    refunded_at := target_case.refunded_at;
    return next;
    return;
  end if;

  if target_case.stock_processed_at is null then
    update public.products as product
    set stock_quantity = product.stock_quantity + returned.quantity
    from (
      select
        rci.product_slug,
        sum(rci.quantity)::integer as quantity
      from public.return_case_items rci
      where rci.return_case_id = target_case.id
        and rci.restock_action = 'restock'
        and rci.restocked_at is null
      group by rci.product_slug
    ) as returned
    where product.slug = returned.product_slug;

    update public.return_case_items as rci
    set restocked_at = now()
    where rci.return_case_id = target_case.id
      and rci.restock_action = 'restock'
      and rci.restocked_at is null;
  end if;

  update public.return_cases
  set
    status = 'closed',
    approved_refund_amount = greatest(0, coalesce(p_refund_amount, 0)),
    stripe_refund_id = coalesce(public.return_cases.stripe_refund_id, nullif(p_refund_id, '')),
    refunded_at = case
      when nullif(p_refund_id, '') is not null then coalesce(public.return_cases.refunded_at, now())
      else public.return_cases.refunded_at
    end,
    stock_processed_at = coalesce(public.return_cases.stock_processed_at, now())
  where id = target_case.id
  returning
    public.return_cases.id,
    public.return_cases.status,
    public.return_cases.stock_processed_at,
    public.return_cases.stripe_refund_id,
    public.return_cases.refunded_at
  into return_case_id, status, stock_processed_at, stripe_refund_id, refunded_at;

  return next;
end;
$$;

revoke all on function public.complete_return_case(uuid, text, numeric) from public;
revoke all on function public.complete_return_case(uuid, text, numeric) from anon;
revoke all on function public.complete_return_case(uuid, text, numeric) from authenticated;
grant execute on function public.complete_return_case(uuid, text, numeric) to service_role;

-- 015_expense_ledger.sql

create table if not exists public.expense_entries (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null check (
    category in (
      'goods',
      'packaging',
      'shipping',
      'stripe_fee',
      'domain',
      'hosting',
      'marketing',
      'other'
    )
  ),
  description text not null,
  amount numeric(10, 2) not null check (amount >= 0),
  vendor text,
  document_number text,
  document_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expense_entries_date_idx
on public.expense_entries (expense_date desc, created_at desc);

create index if not exists expense_entries_category_date_idx
on public.expense_entries (category, expense_date desc);

drop trigger if exists expense_entries_set_updated_at on public.expense_entries;
create trigger expense_entries_set_updated_at
before update on public.expense_entries
for each row
execute function public.set_updated_at();

alter table public.expense_entries enable row level security;

drop policy if exists "Admins can manage expense entries" on public.expense_entries;
create policy "Admins can manage expense entries"
on public.expense_entries
for all
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

-- 016_product_image_gallery.sql

alter table public.products
  add column if not exists image_urls text[] not null default '{}';

update public.products
set image_urls = array[image_url]
where image_url is not null
  and image_url <> ''
  and cardinality(image_urls) = 0;

-- 017_checkout_active_stock_guard.sql

create or replace function public.create_order_with_stock(
  p_order jsonb,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_number text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  item_record record;
  inserted_order_id uuid;
  inserted_order_number text;
  inserted_created_at timestamptz;
  available_stock integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ORDER_HAS_NO_ITEMS' using errcode = 'P0001';
  end if;

  insert into public.orders as inserted_order (
    order_number,
    customer_full_name,
    customer_email,
    customer_phone,
    delivery_method,
    delivery_address,
    delivery_city,
    delivery_street,
    delivery_building_number,
    delivery_postal_code,
    delivery_country,
    pickup_point,
    notes,
    subtotal,
    discount_code,
    discount_total,
    delivery_cost,
    total,
    payment_method,
    status
  ) values (
    p_order->>'order_number',
    p_order->>'customer_full_name',
    p_order->>'customer_email',
    p_order->>'customer_phone',
    p_order->>'delivery_method',
    p_order->>'delivery_address',
    nullif(p_order->>'delivery_city', ''),
    nullif(p_order->>'delivery_street', ''),
    nullif(p_order->>'delivery_building_number', ''),
    nullif(p_order->>'delivery_postal_code', ''),
    coalesce(nullif(p_order->>'delivery_country', ''), 'Polska'),
    nullif(p_order->>'pickup_point', ''),
    nullif(p_order->>'notes', ''),
    (p_order->>'subtotal')::numeric,
    nullif(p_order->>'discount_code', ''),
    coalesce((p_order->>'discount_total')::numeric, 0),
    (p_order->>'delivery_cost')::numeric,
    (p_order->>'total')::numeric,
    coalesce(nullif(p_order->>'payment_method', ''), 'manual'),
    'new'::public.order_status
  )
  returning
    inserted_order.id,
    inserted_order.order_number,
    inserted_order.created_at
  into inserted_order_id, inserted_order_number, inserted_created_at;

  for item_record in
    select *
    from jsonb_to_recordset(p_items) as item(
      product_slug text,
      product_name text,
      unit_price numeric,
      quantity integer,
      line_total numeric
    )
  loop
    if item_record.quantity is null or item_record.quantity <= 0 then
      raise exception 'ORDER_INVALID_ITEM_QUANTITY' using errcode = 'P0001';
    end if;

    update public.products
    set stock_quantity = stock_quantity - item_record.quantity
    where slug = item_record.product_slug
      and is_active = true
      and stock_quantity >= item_record.quantity;

    if not found then
      select stock_quantity
      into available_stock
      from public.products
      where slug = item_record.product_slug
      for update;

      raise exception 'ORDER_INSUFFICIENT_STOCK'
        using
          errcode = 'P0001',
          detail = jsonb_build_object(
            'slug', item_record.product_slug,
            'requested', item_record.quantity,
            'available', coalesce(available_stock, 0)
          )::text;
    end if;

    insert into public.order_items (
      order_id,
      product_slug,
      product_name,
      unit_price,
      quantity,
      line_total
    ) values (
      inserted_order_id,
      item_record.product_slug,
      item_record.product_name,
      item_record.unit_price,
      item_record.quantity,
      item_record.line_total
    );
  end loop;

  order_id := inserted_order_id;
  order_number := inserted_order_number;
  created_at := inserted_created_at;
  return next;
end;
$$;

revoke all on function public.create_order_with_stock(jsonb, jsonb) from public;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from anon;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from authenticated;
grant execute on function public.create_order_with_stock(jsonb, jsonb) to service_role;

-- 018_products_sku_default.sql

alter table public.products
  alter column sku set default ('SC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)));

-- 019_random_product_sku.sql

create or replace function public.generate_product_sku()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  sku_length constant integer := 10;
  candidate text;
  random_bytes bytea;
  byte_index integer;
begin
  loop
    candidate := '';
    random_bytes := gen_random_bytes(sku_length);

    for byte_index in 0..(sku_length - 1) loop
      candidate := candidate || substr(
        alphabet,
        (get_byte(random_bytes, byte_index) % length(alphabet)) + 1,
        1
      );
    end loop;

    exit when not exists (
      select 1
      from public.products product
      where product.sku = candidate
    );
  end loop;

  return candidate;
end;
$$;

alter table public.products
  alter column sku set default public.generate_product_sku();

-- 020_refund_expense_entries.sql

alter table public.expense_entries
  drop constraint if exists expense_entries_category_check,
  add constraint expense_entries_category_check
  check (
    category in (
      'goods',
      'packaging',
      'shipping',
      'stripe_fee',
      'refund',
      'domain',
      'hosting',
      'marketing',
      'other'
    )
  );

create unique index if not exists expense_entries_refund_document_number_idx
on public.expense_entries (document_number)
where category = 'refund'
  and document_number is not null;

-- 021_backfill_refund_expenses.sql



-- 022_remove_customer_refunds_from_expenses.sql

delete from public.expense_entries
where category = 'refund'
  and vendor = 'Stripe'
  and document_number is not null
  and (
    description like 'Zwrot środków do zamówienia %'
    or description like 'Zwrot środków RET% do zamówienia %'
  );

-- 023_return_item_conditions.sql

alter table public.return_case_items
  add column if not exists return_condition text not null default 'needs_review',
  add column if not exists return_to_stock boolean not null default false,
  add column if not exists disposal_reason text;

update public.return_case_items
set
  return_condition = case restock_action
    when 'restock' then 'sellable'
    when 'discard' then 'unsellable'
    else 'needs_review'
  end,
  return_to_stock = restock_action = 'restock',
  disposal_reason = case
    when restock_action = 'discard'
      then coalesce(nullif(trim(condition_note), ''), 'Oznaczono jako niewracający na magazyn przed dodaniem powodów.')
    else disposal_reason
  end
where return_condition = 'needs_review'
  and restock_action <> 'pending';

alter table public.return_case_items
  drop constraint if exists return_case_items_return_condition_check,
  add constraint return_case_items_return_condition_check
  check (return_condition in ('sellable', 'unsellable', 'needs_review'));

alter table public.return_case_items
  drop constraint if exists return_case_items_return_to_stock_check,
  add constraint return_case_items_return_to_stock_check
  check (
    (return_condition = 'sellable' and return_to_stock = true)
    or (return_condition in ('unsellable', 'needs_review') and return_to_stock = false)
  );

alter table public.return_case_items
  drop constraint if exists return_case_items_unsellable_reason_check,
  add constraint return_case_items_unsellable_reason_check
  check (
    return_condition <> 'unsellable'
    or nullif(trim(coalesce(disposal_reason, '')), '') is not null
  );

create or replace function public.complete_return_case(
  p_return_case_id uuid,
  p_refund_id text default null,
  p_refund_amount numeric default 0
)
returns table (
  return_case_id uuid,
  status text,
  stock_processed_at timestamptz,
  stripe_refund_id text,
  refunded_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  target_case public.return_cases%rowtype;
begin
  if p_return_case_id is null then
    raise exception 'RETURN_CASE_REQUIRED' using errcode = 'P0001';
  end if;

  select *
  into target_case
  from public.return_cases
  where id = p_return_case_id
  for update;

  if not found then
    raise exception 'RETURN_CASE_NOT_FOUND' using errcode = 'P0001';
  end if;

  if target_case.status = 'closed' then
    return_case_id := target_case.id;
    status := target_case.status;
    stock_processed_at := target_case.stock_processed_at;
    stripe_refund_id := target_case.stripe_refund_id;
    refunded_at := target_case.refunded_at;
    return next;
    return;
  end if;

  if exists (
    select 1
    from public.return_case_items rci
    where rci.return_case_id = target_case.id
      and rci.return_condition = 'needs_review'
  ) then
    raise exception 'RETURN_STOCK_DECISION_REQUIRED' using errcode = 'P0001';
  end if;

  if target_case.stock_processed_at is null then
    update public.products as product
    set stock_quantity = product.stock_quantity + returned.quantity
    from (
      select
        rci.product_slug,
        sum(rci.quantity)::integer as quantity
      from public.return_case_items rci
      where rci.return_case_id = target_case.id
        and rci.return_condition = 'sellable'
        and rci.return_to_stock = true
        and rci.restocked_at is null
      group by rci.product_slug
    ) as returned
    where product.slug = returned.product_slug;

    update public.return_case_items as rci
    set restocked_at = now()
    where rci.return_case_id = target_case.id
      and rci.return_condition = 'sellable'
      and rci.return_to_stock = true
      and rci.restocked_at is null;
  end if;

  update public.return_cases
  set
    status = 'closed',
    approved_refund_amount = greatest(0, coalesce(p_refund_amount, 0)),
    stripe_refund_id = coalesce(public.return_cases.stripe_refund_id, nullif(p_refund_id, '')),
    refunded_at = case
      when nullif(p_refund_id, '') is not null then coalesce(public.return_cases.refunded_at, now())
      else public.return_cases.refunded_at
    end,
    stock_processed_at = coalesce(public.return_cases.stock_processed_at, now())
  where id = target_case.id
  returning
    public.return_cases.id,
    public.return_cases.status,
    public.return_cases.stock_processed_at,
    public.return_cases.stripe_refund_id,
    public.return_cases.refunded_at
  into return_case_id, status, stock_processed_at, stripe_refund_id, refunded_at;

  return next;
end;
$$;

revoke all on function public.complete_return_case(uuid, text, numeric) from public;
revoke all on function public.complete_return_case(uuid, text, numeric) from anon;
revoke all on function public.complete_return_case(uuid, text, numeric) from authenticated;
grant execute on function public.complete_return_case(uuid, text, numeric) to service_role;

-- 024_product_purchase_price_profit.sql

alter table public.products
add column if not exists purchase_price numeric(10, 2) not null default 0
check (purchase_price >= 0);

alter table public.order_items
add column if not exists unit_purchase_price numeric(10, 2) not null default 0
check (unit_purchase_price >= 0);

alter table public.order_items
add column if not exists purchase_total numeric(10, 2) not null default 0
check (purchase_total >= 0);

update public.order_items as order_item
set
  unit_purchase_price = coalesce(product.purchase_price, 0),
  purchase_total = round(coalesce(product.purchase_price, 0) * order_item.quantity, 2)
from public.products as product
where product.slug = order_item.product_slug
  and order_item.unit_purchase_price = 0
  and order_item.purchase_total = 0;

create or replace function public.create_order_with_stock(
  p_order jsonb,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_number text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  item_record record;
  inserted_order_id uuid;
  inserted_order_number text;
  inserted_created_at timestamptz;
  available_stock integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ORDER_HAS_NO_ITEMS' using errcode = 'P0001';
  end if;

  insert into public.orders as inserted_order (
    order_number,
    customer_full_name,
    customer_email,
    customer_phone,
    delivery_method,
    delivery_address,
    delivery_city,
    delivery_street,
    delivery_building_number,
    delivery_postal_code,
    delivery_country,
    pickup_point,
    notes,
    subtotal,
    discount_code,
    discount_total,
    delivery_cost,
    total,
    payment_method,
    status
  ) values (
    p_order->>'order_number',
    p_order->>'customer_full_name',
    p_order->>'customer_email',
    p_order->>'customer_phone',
    p_order->>'delivery_method',
    p_order->>'delivery_address',
    nullif(p_order->>'delivery_city', ''),
    nullif(p_order->>'delivery_street', ''),
    nullif(p_order->>'delivery_building_number', ''),
    nullif(p_order->>'delivery_postal_code', ''),
    coalesce(nullif(p_order->>'delivery_country', ''), 'Polska'),
    nullif(p_order->>'pickup_point', ''),
    nullif(p_order->>'notes', ''),
    (p_order->>'subtotal')::numeric,
    nullif(p_order->>'discount_code', ''),
    coalesce((p_order->>'discount_total')::numeric, 0),
    (p_order->>'delivery_cost')::numeric,
    (p_order->>'total')::numeric,
    coalesce(nullif(p_order->>'payment_method', ''), 'manual'),
    'new'::public.order_status
  )
  returning
    inserted_order.id,
    inserted_order.order_number,
    inserted_order.created_at
  into inserted_order_id, inserted_order_number, inserted_created_at;

  for item_record in
    select *
    from jsonb_to_recordset(p_items) as item(
      product_slug text,
      product_name text,
      unit_price numeric,
      unit_purchase_price numeric,
      quantity integer,
      line_total numeric,
      purchase_total numeric
    )
  loop
    if item_record.quantity is null or item_record.quantity <= 0 then
      raise exception 'ORDER_INVALID_ITEM_QUANTITY' using errcode = 'P0001';
    end if;

    update public.products
    set stock_quantity = stock_quantity - item_record.quantity
    where slug = item_record.product_slug
      and is_active = true
      and stock_quantity >= item_record.quantity;

    if not found then
      select stock_quantity
      into available_stock
      from public.products
      where slug = item_record.product_slug
      for update;

      raise exception 'ORDER_INSUFFICIENT_STOCK'
        using
          errcode = 'P0001',
          detail = jsonb_build_object(
            'slug', item_record.product_slug,
            'requested', item_record.quantity,
            'available', coalesce(available_stock, 0)
          )::text;
    end if;

    insert into public.order_items (
      order_id,
      product_slug,
      product_name,
      unit_price,
      unit_purchase_price,
      quantity,
      line_total,
      purchase_total
    ) values (
      inserted_order_id,
      item_record.product_slug,
      item_record.product_name,
      item_record.unit_price,
      coalesce(item_record.unit_purchase_price, 0),
      item_record.quantity,
      item_record.line_total,
      coalesce(
        item_record.purchase_total,
        round(coalesce(item_record.unit_purchase_price, 0) * item_record.quantity, 2)
      )
    );
  end loop;

  order_id := inserted_order_id;
  order_number := inserted_order_number;
  created_at := inserted_created_at;
  return next;
end;
$$;

revoke all on function public.create_order_with_stock(jsonb, jsonb) from public;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from anon;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from authenticated;
grant execute on function public.create_order_with_stock(jsonb, jsonb) to service_role;

-- 026_expense_payment_method.sql

alter table public.expense_entries
  add column if not exists payment_method text not null default 'other';

alter table public.expense_entries
  drop constraint if exists expense_entries_payment_method_check,
  add constraint expense_entries_payment_method_check
  check (
    payment_method in (
      'blik',
      'transfer',
      'cash',
      'cod',
      'other'
    )
  );

-- 029_checkout_marketing_consent.sql

create table if not exists public.marketing_consents (
  order_id uuid primary key references public.orders(id) on delete cascade,
  email text not null,
  consent_version text not null,
  consent_text text not null,
  consented_at timestamptz not null default now()
);

create index if not exists marketing_consents_email_idx
  on public.marketing_consents (lower(email));

alter table public.marketing_consents enable row level security;

create policy "Admins can read marketing consents"
  on public.marketing_consents for select to authenticated
  using (exists (
    select 1 from public.admin_profiles as profile
    where profile.user_id = auth.uid() and profile.role = 'admin'
  ));

revoke all on public.marketing_consents from public, anon, authenticated;
grant select on public.marketing_consents to authenticated;
grant all on public.marketing_consents to service_role;

-- 030_conversion_events.sql

create table if not exists public.conversion_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (
    event_type in (
      'page_view',
      'product_view',
      'add_to_cart',
      'checkout_started',
      'order_created',
      'order_paid'
    )
  ),
  visitor_id text not null,
  session_id text not null,
  page_path text,
  page_title text,
  referrer text,
  product_slug text,
  product_name text,
  product_category text,
  order_id uuid references public.orders(id) on delete set null,
  order_number text,
  amount numeric(10, 2),
  quantity integer check (quantity is null or quantity > 0),
  metadata jsonb not null default '{}'::jsonb,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists conversion_events_created_idx
on public.conversion_events (created_at desc);

create index if not exists conversion_events_type_created_idx
on public.conversion_events (event_type, created_at desc);

create index if not exists conversion_events_product_created_idx
on public.conversion_events (product_slug, created_at desc)
where product_slug is not null;

create index if not exists conversion_events_session_created_idx
on public.conversion_events (session_id, created_at desc);

alter table public.conversion_events enable row level security;

drop policy if exists "Admins can manage conversion events" on public.conversion_events;
create policy "Admins can manage conversion events"
on public.conversion_events
for all
to authenticated
using (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.admin_profiles ap
    where ap.user_id = auth.uid()
      and ap.role = 'admin'
  )
);

-- 030_marketing_preferences.sql

create table if not exists public.marketing_preferences (
  email text primary key,
  is_active boolean not null default true,
  last_consented_at timestamptz not null,
  revoked_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint marketing_preferences_email_lowercase check (email = lower(email)),
  constraint marketing_preferences_status_check check (
    (is_active and revoked_at is null)
    or (not is_active and revoked_at is not null)
  )
);

comment on table public.marketing_consents is
  'Historical proof of opt-in. Do not use as a marketing recipient list.';
comment on table public.marketing_preferences is
  'Current marketing email eligibility. Send only when is_active is true.';

create index if not exists marketing_preferences_last_consented_idx
  on public.marketing_preferences (last_consented_at desc);

alter table public.marketing_consents
  alter column consented_at set default clock_timestamp();

insert into public.marketing_preferences (
  email, is_active, last_consented_at, revoked_at
)
select distinct on (lower(email))
  lower(email), true, consented_at, null
from public.marketing_consents
order by lower(email), consented_at desc, order_id desc
on conflict (email) do nothing;

create or replace function public.activate_marketing_preference()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  insert into public.marketing_preferences (
    email, is_active, last_consented_at, revoked_at, updated_at
  ) values (
    lower(new.email), true, new.consented_at, null, clock_timestamp()
  )
  on conflict (email) do update set
    is_active = true,
    last_consented_at = excluded.last_consented_at,
    revoked_at = null,
    updated_at = clock_timestamp()
  where excluded.last_consented_at > public.marketing_preferences.last_consented_at
    and (
      public.marketing_preferences.revoked_at is null
      or excluded.last_consented_at > public.marketing_preferences.revoked_at
    );
  return new;
end;
$$;

create trigger marketing_consent_activates_preference
after insert on public.marketing_consents
for each row execute function public.activate_marketing_preference();

alter table public.marketing_preferences enable row level security;

create policy "Admins can read marketing preferences"
on public.marketing_preferences for select to authenticated
using (exists (
  select 1 from public.admin_profiles as profile
  where profile.user_id = auth.uid() and profile.role = 'admin'
));

revoke all on public.marketing_preferences from public, anon, authenticated;
grant select on public.marketing_preferences to authenticated;
grant all on public.marketing_preferences to service_role;

create or replace function public.revoke_marketing_preference(p_email text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  changed_rows integer;
  revoked_time timestamptz := clock_timestamp();
begin
  if not exists (
    select 1 from public.admin_profiles as profile
    where profile.user_id = auth.uid() and profile.role = 'admin'
  ) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;

  update public.marketing_preferences
  set is_active = false,
      revoked_at = revoked_time,
      updated_at = revoked_time
  where email = lower(trim(p_email)) and is_active = true;

  get diagnostics changed_rows = row_count;
  return changed_rows > 0;
end;
$$;

revoke all on function public.revoke_marketing_preference(text) from public, anon;
grant execute on function public.revoke_marketing_preference(text) to authenticated;

-- 031_fix_order_stock_restore_functions.sql

create or replace function public.cancel_order_and_restore_stock(
  p_order_id uuid default null,
  p_checkout_session_id text default null
)
returns table (
  order_id uuid,
  status public.order_status,
  stock_restored_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order public.orders%rowtype;
begin
  if p_order_id is null and p_checkout_session_id is null then
    raise exception 'ORDER_CANCEL_TARGET_REQUIRED' using errcode = 'P0001';
  end if;

  select *
  into target_order
  from public.orders as target
  where
    (p_order_id is not null and target.id = p_order_id)
    or (
      p_checkout_session_id is not null
      and target.stripe_checkout_session_id = p_checkout_session_id
    )
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if target_order.status in ('paid', 'shipped') then
    raise exception 'ORDER_CANNOT_RESTORE_PAID_STOCK' using errcode = 'P0001';
  end if;

  if target_order.stock_restored_at is null then
    update public.products as product
    set stock_quantity = product.stock_quantity + restored.quantity
    from (
      select
        order_item.product_slug,
        sum(order_item.quantity)::integer as quantity
      from public.order_items as order_item
      where order_item.order_id = target_order.id
      group by order_item.product_slug
    ) as restored
    where product.slug = restored.product_slug;
  end if;

  update public.orders as updated_order
  set
    status = 'cancelled'::public.order_status,
    stock_restored_at = coalesce(updated_order.stock_restored_at, now())
  where updated_order.id = target_order.id
  returning
    updated_order.id,
    updated_order.status,
    updated_order.stock_restored_at
  into order_id, status, stock_restored_at;

  return next;
end;
$$;

revoke all on function public.cancel_order_and_restore_stock(uuid, text) from public;
revoke all on function public.cancel_order_and_restore_stock(uuid, text) from anon;
revoke all on function public.cancel_order_and_restore_stock(uuid, text) from authenticated;
grant execute on function public.cancel_order_and_restore_stock(uuid, text) to service_role;

create or replace function public.cancel_paid_order_after_refund(
  p_order_id uuid,
  p_refund_id text,
  p_refund_reason text default null
)
returns table (
  order_id uuid,
  status public.order_status,
  stock_restored_at timestamptz,
  stripe_refund_id text,
  refunded_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order public.orders%rowtype;
begin
  if p_order_id is null then
    raise exception 'ORDER_CANCEL_TARGET_REQUIRED' using errcode = 'P0001';
  end if;

  select *
  into target_order
  from public.orders as target
  where target.id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if target_order.status = 'shipped' then
    raise exception 'ORDER_CANNOT_REFUND_SHIPPED' using errcode = 'P0001';
  end if;

  if target_order.status = 'cancelled' then
    if target_order.stripe_refund_id is not null then
      order_id := target_order.id;
      status := target_order.status;
      stock_restored_at := target_order.stock_restored_at;
      stripe_refund_id := target_order.stripe_refund_id;
      refunded_at := target_order.refunded_at;
      return next;
      return;
    end if;

    raise exception 'ORDER_ALREADY_CANCELLED' using errcode = 'P0001';
  end if;

  if target_order.status <> 'paid' then
    raise exception 'ORDER_NOT_PAID' using errcode = 'P0001';
  end if;

  if target_order.stock_restored_at is null then
    update public.products as product
    set stock_quantity = product.stock_quantity + restored.quantity
    from (
      select
        order_item.product_slug,
        sum(order_item.quantity)::integer as quantity
      from public.order_items as order_item
      where order_item.order_id = target_order.id
      group by order_item.product_slug
    ) as restored
    where product.slug = restored.product_slug;
  end if;

  update public.orders as updated_order
  set
    status = 'cancelled'::public.order_status,
    stock_restored_at = coalesce(updated_order.stock_restored_at, now()),
    stripe_refund_id = coalesce(updated_order.stripe_refund_id, nullif(p_refund_id, '')),
    refunded_at = coalesce(updated_order.refunded_at, now()),
    refund_reason = nullif(p_refund_reason, '')
  where updated_order.id = target_order.id
  returning
    updated_order.id,
    updated_order.status,
    updated_order.stock_restored_at,
    updated_order.stripe_refund_id,
    updated_order.refunded_at
  into order_id, status, stock_restored_at, stripe_refund_id, refunded_at;

  return next;
end;
$$;

revoke all on function public.cancel_paid_order_after_refund(uuid, text, text) from public;
revoke all on function public.cancel_paid_order_after_refund(uuid, text, text) from anon;
revoke all on function public.cancel_paid_order_after_refund(uuid, text, text) from authenticated;
grant execute on function public.cancel_paid_order_after_refund(uuid, text, text) to service_role;

-- 031_marketing_mailings.sql

create table public.marketing_mailings (
  campaign_key text not null,
  email text not null references public.marketing_preferences(email),
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'failed')),
  provider_id text,
  attempted_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (campaign_key, email)
);

alter table public.marketing_mailings enable row level security;
revoke all on public.marketing_mailings from public, anon, authenticated;
grant all on public.marketing_mailings to service_role;

create or replace function public.claim_marketing_mailing(p_campaign_key text, p_email text)
returns boolean language plpgsql security definer set search_path = public as $$
declare claimed boolean;
begin
  if auth.role() <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  insert into public.marketing_mailings (campaign_key, email)
  select p_campaign_key, preference.email
  from public.marketing_preferences as preference
  where preference.email = lower(p_email) and preference.is_active
  on conflict do nothing;
  claimed := found;
  return claimed;
end;
$$;

revoke all on function public.claim_marketing_mailing(text, text) from public, anon, authenticated;
grant execute on function public.claim_marketing_mailing(text, text) to service_role;

create or replace function public.unsubscribe_marketing(p_email text, p_consented_at timestamptz)
returns boolean language plpgsql security definer set search_path = public as $$
declare changed_rows integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  update public.marketing_preferences
  set is_active = false, revoked_at = clock_timestamp(), updated_at = clock_timestamp()
  where email = lower(p_email) and is_active and last_consented_at = p_consented_at;
  get diagnostics changed_rows = row_count;
  return changed_rows > 0;
end;
$$;

revoke all on function public.unsubscribe_marketing(text, timestamptz) from public, anon, authenticated;
grant execute on function public.unsubscribe_marketing(text, timestamptz) to service_role;

-- 032_optimize_unpaid_order_expiration.sql

create index if not exists orders_unpaid_expiration_lookup_idx
on public.orders (created_at asc, id)
where payment_method = 'stripe'
  and status in ('new'::public.order_status, 'confirmed'::public.order_status)
  and stock_restored_at is null;

-- 033_launch_readiness_hardening.sql

create table if not exists public.rate_limit_buckets (
  rate_key text primary key,
  count integer not null default 0 check (count >= 0),
  reset_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists rate_limit_buckets_reset_idx
on public.rate_limit_buckets (reset_at);

alter table public.rate_limit_buckets enable row level security;

create or replace function public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  remaining integer,
  retry_after integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  now_at timestamptz := now();
  current_bucket public.rate_limit_buckets%rowtype;
begin
  if nullif(p_key, '') is null then
    raise exception 'RATE_LIMIT_KEY_REQUIRED' using errcode = 'P0001';
  end if;

  if p_limit is null or p_limit <= 0 then
    raise exception 'RATE_LIMIT_INVALID_LIMIT' using errcode = 'P0001';
  end if;

  if p_window_seconds is null or p_window_seconds <= 0 then
    raise exception 'RATE_LIMIT_INVALID_WINDOW' using errcode = 'P0001';
  end if;

  delete from public.rate_limit_buckets
  where reset_at < now_at - interval '1 day';

  insert into public.rate_limit_buckets as bucket (
    rate_key,
    count,
    reset_at,
    updated_at
  )
  values (
    p_key,
    1,
    now_at + make_interval(secs => p_window_seconds),
    now_at
  )
  on conflict (rate_key) do update
  set
    count = case
      when bucket.reset_at <= now_at then 1
      else bucket.count + 1
    end,
    reset_at = case
      when bucket.reset_at <= now_at then now_at + make_interval(secs => p_window_seconds)
      else bucket.reset_at
    end,
    updated_at = now_at
  returning *
  into current_bucket;

  allowed := current_bucket.count <= p_limit;
  remaining := greatest(0, p_limit - current_bucket.count);
  retry_after := case
    when allowed then 0
    else greatest(
      1,
      ceil(extract(epoch from current_bucket.reset_at - now_at))::integer
    )
  end;

  return next;
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public;
revoke all on function public.check_rate_limit(text, integer, integer) from anon;
revoke all on function public.check_rate_limit(text, integer, integer) from authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

alter table public.orders
add column if not exists refund_total numeric(10, 2) not null default 0
check (refund_total >= 0);

alter table public.orders
add column if not exists refund_products_total numeric(10, 2) not null default 0
check (refund_products_total >= 0);

alter table public.orders
add column if not exists refund_delivery_total numeric(10, 2) not null default 0
check (refund_delivery_total >= 0);

alter table public.orders
add column if not exists stripe_payment_method_type text;

update public.orders
set
  refund_total = round(greatest(0, subtotal - discount_total) + delivery_cost, 2),
  refund_products_total = round(greatest(0, subtotal - discount_total), 2),
  refund_delivery_total = delivery_cost
where stripe_refund_id is not null
  and refund_total = 0;

alter table public.return_cases
add column if not exists approved_product_refund_amount numeric(10, 2) not null default 0
check (approved_product_refund_amount >= 0);

alter table public.return_cases
add column if not exists approved_delivery_refund_amount numeric(10, 2) not null default 0
check (approved_delivery_refund_amount >= 0);

alter table public.return_cases
add column if not exists delivery_refunded boolean not null default false;

update public.return_cases
set
  approved_product_refund_amount = approved_refund_amount,
  approved_delivery_refund_amount = 0,
  delivery_refunded = false
where approved_refund_amount > 0
  and approved_product_refund_amount = 0
  and approved_delivery_refund_amount = 0;

drop function if exists public.cancel_paid_order_after_refund(uuid, text, text);

create or replace function public.cancel_paid_order_after_refund(
  p_order_id uuid,
  p_refund_id text,
  p_refund_reason text default null,
  p_refund_amount numeric default 0,
  p_refund_product_amount numeric default 0,
  p_refund_delivery_amount numeric default 0
)
returns table (
  order_id uuid,
  status public.order_status,
  stock_restored_at timestamptz,
  stripe_refund_id text,
  refunded_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order public.orders%rowtype;
  normalized_refund_amount numeric := greatest(0, coalesce(p_refund_amount, 0));
  normalized_product_amount numeric := greatest(0, coalesce(p_refund_product_amount, 0));
  normalized_delivery_amount numeric := greatest(0, coalesce(p_refund_delivery_amount, 0));
begin
  if p_order_id is null then
    raise exception 'ORDER_CANCEL_TARGET_REQUIRED' using errcode = 'P0001';
  end if;

  select *
  into target_order
  from public.orders as target
  where target.id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;

  if target_order.status = 'shipped' then
    raise exception 'ORDER_CANNOT_REFUND_SHIPPED' using errcode = 'P0001';
  end if;

  if target_order.status = 'cancelled' then
    if target_order.stripe_refund_id is not null then
      order_id := target_order.id;
      status := target_order.status;
      stock_restored_at := target_order.stock_restored_at;
      stripe_refund_id := target_order.stripe_refund_id;
      refunded_at := target_order.refunded_at;
      return next;
      return;
    end if;

    raise exception 'ORDER_ALREADY_CANCELLED' using errcode = 'P0001';
  end if;

  if target_order.status <> 'paid' then
    raise exception 'ORDER_NOT_PAID' using errcode = 'P0001';
  end if;

  if normalized_refund_amount = 0 then
    normalized_refund_amount := round(
      greatest(0, target_order.subtotal - target_order.discount_total) + target_order.delivery_cost,
      2
    );
  end if;

  if normalized_product_amount = 0 and normalized_delivery_amount = 0 then
    normalized_product_amount := round(greatest(0, target_order.subtotal - target_order.discount_total), 2);
    normalized_delivery_amount := round(target_order.delivery_cost, 2);
  end if;

  if target_order.stock_restored_at is null then
    update public.products as product
    set stock_quantity = product.stock_quantity + restored.quantity
    from (
      select
        order_item.product_slug,
        sum(order_item.quantity)::integer as quantity
      from public.order_items as order_item
      where order_item.order_id = target_order.id
      group by order_item.product_slug
    ) as restored
    where product.slug = restored.product_slug;
  end if;

  update public.orders as updated_order
  set
    status = 'cancelled'::public.order_status,
    stock_restored_at = coalesce(updated_order.stock_restored_at, now()),
    stripe_refund_id = coalesce(updated_order.stripe_refund_id, nullif(p_refund_id, '')),
    refunded_at = coalesce(updated_order.refunded_at, now()),
    refund_reason = nullif(p_refund_reason, ''),
    refund_total = normalized_refund_amount,
    refund_products_total = normalized_product_amount,
    refund_delivery_total = normalized_delivery_amount
  where updated_order.id = target_order.id
  returning
    updated_order.id,
    updated_order.status,
    updated_order.stock_restored_at,
    updated_order.stripe_refund_id,
    updated_order.refunded_at
  into order_id, status, stock_restored_at, stripe_refund_id, refunded_at;

  return next;
end;
$$;

revoke all on function public.cancel_paid_order_after_refund(uuid, text, text, numeric, numeric, numeric) from public;
revoke all on function public.cancel_paid_order_after_refund(uuid, text, text, numeric, numeric, numeric) from anon;
revoke all on function public.cancel_paid_order_after_refund(uuid, text, text, numeric, numeric, numeric) from authenticated;
grant execute on function public.cancel_paid_order_after_refund(uuid, text, text, numeric, numeric, numeric) to service_role;

drop function if exists public.complete_return_case(uuid, text, numeric);

create or replace function public.complete_return_case(
  p_return_case_id uuid,
  p_refund_id text default null,
  p_refund_amount numeric default 0,
  p_delivery_refund_amount numeric default 0
)
returns table (
  return_case_id uuid,
  status text,
  stock_processed_at timestamptz,
  stripe_refund_id text,
  refunded_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  target_case public.return_cases%rowtype;
  normalized_refund_amount numeric := greatest(0, coalesce(p_refund_amount, 0));
  normalized_delivery_amount numeric := greatest(0, coalesce(p_delivery_refund_amount, 0));
  normalized_product_amount numeric := 0;
begin
  if p_return_case_id is null then
    raise exception 'RETURN_CASE_REQUIRED' using errcode = 'P0001';
  end if;

  select *
  into target_case
  from public.return_cases
  where id = p_return_case_id
  for update;

  if not found then
    raise exception 'RETURN_CASE_NOT_FOUND' using errcode = 'P0001';
  end if;

  if target_case.status = 'closed' then
    return_case_id := target_case.id;
    status := target_case.status;
    stock_processed_at := target_case.stock_processed_at;
    stripe_refund_id := target_case.stripe_refund_id;
    refunded_at := target_case.refunded_at;
    return next;
    return;
  end if;

  normalized_delivery_amount := least(normalized_delivery_amount, normalized_refund_amount);
  normalized_product_amount := greatest(0, normalized_refund_amount - normalized_delivery_amount);

  if exists (
    select 1
    from public.return_case_items rci
    where rci.return_case_id = target_case.id
      and rci.return_condition = 'needs_review'
  ) then
    raise exception 'RETURN_STOCK_DECISION_REQUIRED' using errcode = 'P0001';
  end if;

  if target_case.stock_processed_at is null then
    update public.products as product
    set stock_quantity = product.stock_quantity + returned.quantity
    from (
      select
        rci.product_slug,
        sum(rci.quantity)::integer as quantity
      from public.return_case_items rci
      where rci.return_case_id = target_case.id
        and rci.return_condition = 'sellable'
        and rci.return_to_stock = true
        and rci.restocked_at is null
      group by rci.product_slug
    ) as returned
    where product.slug = returned.product_slug;

    update public.return_case_items as rci
    set restocked_at = now()
    where rci.return_case_id = target_case.id
      and rci.return_condition = 'sellable'
      and rci.return_to_stock = true
      and rci.restocked_at is null;
  end if;

  update public.return_cases
  set
    status = 'closed',
    approved_refund_amount = normalized_refund_amount,
    approved_product_refund_amount = normalized_product_amount,
    approved_delivery_refund_amount = normalized_delivery_amount,
    delivery_refunded = normalized_delivery_amount > 0,
    stripe_refund_id = coalesce(public.return_cases.stripe_refund_id, nullif(p_refund_id, '')),
    refunded_at = case
      when nullif(p_refund_id, '') is not null or normalized_refund_amount > 0
        then coalesce(public.return_cases.refunded_at, now())
      else public.return_cases.refunded_at
    end,
    stock_processed_at = coalesce(public.return_cases.stock_processed_at, now())
  where id = target_case.id
  returning
    public.return_cases.id,
    public.return_cases.status,
    public.return_cases.stock_processed_at,
    public.return_cases.stripe_refund_id,
    public.return_cases.refunded_at
  into return_case_id, status, stock_processed_at, stripe_refund_id, refunded_at;

  return next;
end;
$$;

revoke all on function public.complete_return_case(uuid, text, numeric, numeric) from public;
revoke all on function public.complete_return_case(uuid, text, numeric, numeric) from anon;
revoke all on function public.complete_return_case(uuid, text, numeric, numeric) from authenticated;
grant execute on function public.complete_return_case(uuid, text, numeric, numeric) to service_role;

update public.products
set
  rating = 0,
  review_count = 0
where rating <> 0
  or review_count <> 0;

-- 100_private_ebooks.sql

insert into storage.buckets(id,name,public,allowed_mime_types)
values ('ebooks','ebooks',false,array['application/pdf'])
on conflict (id) do update set public=false;

create or replace function public.keep_ebook_available()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.stock_quantity := 1;
  return new;
end;
$$;
drop trigger if exists keep_ebook_available on public.products;
create trigger keep_ebook_available before update of stock_quantity on public.products
for each row when (new.sku like 'SC-%')
execute function public.keep_ebook_available();
insert into public.product_categories(name)
values ('Na co dzień'),('Lekko i fit'),('Zestawy')
on conflict (name) do nothing;

-- 101_unlimited_pdf.sql

create or replace function public.keep_ebook_available()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.stock_quantity := old.stock_quantity;
  return new;
end;
$$;

create or replace function public.create_order_with_stock(
  p_order jsonb,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_number text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  item_record record;
  inserted_order_id uuid;
  inserted_order_number text;
  inserted_created_at timestamptz;
  available_stock integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ORDER_HAS_NO_ITEMS' using errcode = 'P0001';
  end if;

  insert into public.orders as inserted_order (
    order_number,
    customer_full_name,
    customer_email,
    customer_phone,
    delivery_method,
    delivery_address,
    delivery_city,
    delivery_street,
    delivery_building_number,
    delivery_postal_code,
    delivery_country,
    pickup_point,
    notes,
    subtotal,
    discount_code,
    discount_total,
    delivery_cost,
    total,
    payment_method,
    status
  ) values (
    p_order->>'order_number',
    p_order->>'customer_full_name',
    p_order->>'customer_email',
    p_order->>'customer_phone',
    p_order->>'delivery_method',
    p_order->>'delivery_address',
    nullif(p_order->>'delivery_city', ''),
    nullif(p_order->>'delivery_street', ''),
    nullif(p_order->>'delivery_building_number', ''),
    nullif(p_order->>'delivery_postal_code', ''),
    coalesce(nullif(p_order->>'delivery_country', ''), 'Polska'),
    null,
    nullif(p_order->>'notes', ''),
    (p_order->>'subtotal')::numeric,
    nullif(p_order->>'discount_code', ''),
    coalesce((p_order->>'discount_total')::numeric, 0),
    (p_order->>'delivery_cost')::numeric,
    (p_order->>'total')::numeric,
    coalesce(nullif(p_order->>'payment_method', ''), 'manual'),
    'new'::public.order_status
  )
  returning
    inserted_order.id,
    inserted_order.order_number,
    inserted_order.created_at
  into inserted_order_id, inserted_order_number, inserted_created_at;

  for item_record in
    select *
    from jsonb_to_recordset(p_items) as item(
      product_slug text,
      product_name text,
      unit_price numeric,
      unit_purchase_price numeric,
      quantity integer,
      line_total numeric,
      purchase_total numeric
    )
  loop
    if item_record.quantity is null or item_record.quantity <= 0 then
      raise exception 'ORDER_INVALID_ITEM_QUANTITY' using errcode = 'P0001';
    end if;

    if p_order->>'delivery_method' = 'pdf' then
      if item_record.quantity <> 1 or not exists (
        select 1 from public.products p
        join storage.objects f on f.bucket_id = 'ebooks' and f.name = p.slug || '.pdf'
        where p.slug = item_record.product_slug and p.sku like 'SC-%'
          and p.is_active and p.price > 0
      ) then
        raise exception 'ORDER_PDF_UNAVAILABLE' using errcode = 'P0001';
      end if;
    else
      update public.products
      set stock_quantity = stock_quantity - item_record.quantity
      where slug = item_record.product_slug
        and is_active = true
        and stock_quantity >= item_record.quantity;

      if not found then
        select stock_quantity
        into available_stock
        from public.products
        where slug = item_record.product_slug
        for update;

        raise exception 'ORDER_INSUFFICIENT_STOCK'
          using
            errcode = 'P0001',
            detail = jsonb_build_object(
              'slug', item_record.product_slug,
              'requested', item_record.quantity,
              'available', coalesce(available_stock, 0)
            )::text;
      end if;
    end if;

    insert into public.order_items (
      order_id,
      product_slug,
      product_name,
      unit_price,
      unit_purchase_price,
      quantity,
      line_total,
      purchase_total
    ) values (
      inserted_order_id,
      item_record.product_slug,
      item_record.product_name,
      item_record.unit_price,
      coalesce(item_record.unit_purchase_price, 0),
      item_record.quantity,
      item_record.line_total,
      coalesce(
        item_record.purchase_total,
        round(coalesce(item_record.unit_purchase_price, 0) * item_record.quantity, 2)
      )
    );
  end loop;

  order_id := inserted_order_id;
  order_number := inserted_order_number;
  created_at := inserted_created_at;
  return next;
end;
$$;

revoke all on function public.create_order_with_stock(jsonb, jsonb) from public;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from anon;
revoke all on function public.create_order_with_stock(jsonb, jsonb) from authenticated;
grant execute on function public.create_order_with_stock(jsonb, jsonb) to service_role;

create table public.book_reviews (
 item_id uuid primary key references public.order_items(id) on delete cascade,
 stars smallint not null check (stars between 1 and 5),
 body text not null check (char_length(btrim(body)) between 5 and 800),
 state text not null default 'pending' check(state in ('pending','published','hidden')),
 created_at timestamptz not null default now()
);
alter table public.book_reviews enable row level security;
revoke all on public.book_reviews from public,anon,authenticated;
grant select,insert,delete,update(state) on public.book_reviews to service_role;
create view public.visible_reviews with (security_invoker=true) as
select i.product_slug, i.product_name, r.stars,r.body,r.created_at
from public.book_reviews r join public.order_items i on i.id=r.item_id
join public.orders o on o.id=i.order_id
join public.products p on p.slug=i.product_slug
where r.state='published' and o.status='paid' and o.paid_at is not null
and o.stripe_payment_intent_id is not null and o.refunded_at is null and coalesce(o.refund_total,0)=0
and o.stripe_refund_id is null and p.is_active and p.sku like 'SC-%' and p.sku not like 'SC-TEST-%';
revoke all on public.visible_reviews from public,anon,authenticated;
grant select on public.visible_reviews to service_role;
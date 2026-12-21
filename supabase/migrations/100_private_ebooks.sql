-- Apply only to a separately configured ebook store.
insert into storage.buckets(id,name,public,allowed_mime_types)
values ('ebooks','ebooks',false,array['application/pdf'])
on conflict (id) do update set public=false;
-- Preserve availability across reservations and cancellations for digital titles.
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

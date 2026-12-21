grant usage on schema public to anon,authenticated,service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke all on all tables in schema public from anon, authenticated;
grant select on public.products, public.product_categories, public.product_bundle_items to anon, authenticated;
grant select on public.admin_profiles,public.orders,public.order_items,public.order_events,public.conversion_events,public.marketing_preferences to authenticated;
grant select,insert,update,delete on public.products,public.product_categories,public.product_bundle_items,public.discount_codes,public.expense_entries,public.return_cases,public.return_case_items to authenticated;
grant insert on public.order_events to authenticated;
grant update on public.orders to authenticated;
create policy ebooks_service_only on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'ebooks') with check (bucket_id <> 'ebooks');
update storage.buckets set file_size_limit=125829120, allowed_mime_types=array['application/pdf'], public=false where id='ebooks';
alter table public.products alter column sku set default ('SC-' || public.generate_product_sku());

alter policy "Public can read active products" on public.products to authenticated;
create policy public_ebook_catalog on public.products for select to anon using(is_active and sku like 'SC-%');
alter policy "Public can read active bundle items" on public.product_bundle_items to authenticated;
create policy public_ebook_bundles on public.product_bundle_items for select to anon using(exists(select 1 from public.products p where p.sku=bundle_sku and p.is_active));
revoke select on public.products from anon;
grant select(sku,slug,name,price,compare_at_price,category,rating,review_count,description,tag,features,is_active,is_bundle,image_url,image_urls,created_at) on public.products to anon;

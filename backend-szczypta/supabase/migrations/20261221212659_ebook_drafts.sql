alter function public.set_updated_at() set search_path = pg_catalog;
alter function public.generate_product_sku() set search_path = pg_catalog, extensions, public;
revoke execute on function public.generate_product_sku() from public, anon, authenticated;
grant execute on function public.generate_product_sku() to service_role;
alter table public.products alter column sku set default ('SC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)));

insert into public.products (sku,slug,name,category,description,price,is_active,features) values
('SC-NA-CO-DZIEN','na-co-dzien','Na co dzień','Na co dzień','Obiady i posiłki do pracy',0,false,
array['61 przepisów','10 planów tygodniowych','100 stron','8 rozdziałów','Interaktywne listy zakupów','Makarony i kluski, dania na zimno do pracy, kurczak i indyk, mięso i ryby, ryż i kasze, przy kuchennym stole, prosto z piekarnika, zupy i kremy.']),
('SC-LEKKO-I-FIT','lekko-i-fit','Lekko i fit','Lekko i fit','Śniadania, obiady i kolacje',0,false,
array['61 przepisów','10 planów tygodniowych','100 stron','8 rozdziałów','Interaktywne listy zakupów','Przepisy na dwie porcje z informacją o kaloriach, białku, tłuszczach i węglowodanach na porcję.'])
on conflict do nothing;

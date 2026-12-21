# Szczypta Ciepła lokalnie

## SQLite

Użyj Node.js 22.16 lub nowszego i uruchom w katalogu sklepu `npm run dev -- -H 127.0.0.1`. Zmienne Supabase, Stripe i Resend pozostaw puste. Otwórz http://localhost:3000/cms i użyj kodu z pliku `.books/kod-cms.txt`. Wybierz własny e-mail i hasło o długości co najmniej 12 znaków. Po utworzeniu konta kod traci ważność.

Przy pierwszym uruchomieniu SQLite importuje lokalne rekordy JSON. Do wykonania kopii zapasowej zatrzymaj sklep i skopiuj cały katalog `.books` w bezpieczne miejsce. Zawiera bazę, prywatne PDF-y i dane konta. Nie publikuj go.

## Oddzielny Supabase na tym komputerze

1. Uruchom Docker i wykonaj w katalogu sklepu `supabase start --workdir backend-szczypta` przy użyciu Supabase CLI. Migracje w głównym katalogu supabase należą do Pawly.
2. W lokalnym Studio utwórz potwierdzone konto w Authentication. Skopiuj jego UUID i w edytorze SQL tej samej lokalnej instancji wykonaj poniższe polecenie po podmianie UUID.

```sql
insert into public.admin_profiles (user_id, role)
values ('UUID_KONTA'::uuid, 'admin')
on conflict (user_id) do nothing;
```

3. W pliku `.env.local` ustaw NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY i SUPABASE_SECRET_KEY z lokalnego CLI. Użyj adresu 127.0.0.1. Klucz prywatny pozostaw wyłącznie na serwerze.
4. Uruchom ponownie sklep i zaloguj się do CMS kontem z lokalnego Studio. Katalog, PDF-y i konta SQLite pozostają oddzielne. Dodaj produkty w CMS i wgraj własne pliki. Integracje Stripe i Resend wymagają osobnej konfiguracji.

Test `npm run test:backend` wykonuje migracje w PGlite z symulacją schematów Auth i Storage. Nie uruchamia usług Supabase ani wysyłki maili.

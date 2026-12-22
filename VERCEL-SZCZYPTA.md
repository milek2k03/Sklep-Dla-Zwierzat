# Szczypta Ciepła na Vercel

Plan dla gałęzi `sklep-ebook` i osobnego projektu `pawly-team-shop/szczypta-ciepla`. Docelowy adres to `https://www.szczyptaciepla.pl`. Projekt `sklep-dla-zwierzat` pozostaje niezależny.

## Dostęp do PDF

Ustaw na serwerze `EBOOK_ACCESS_SECRET` z co najmniej 32 losowych bajtów zapisanych w formacie hex. Zmiana sekretu unieważnia dotychczasowe linki i zapamiętane przeglądarki. Nowe linki można uzyskać w sekcji Moje e-booki. Pliki źródłowe w prywatnym zasobniku `ebooks` powinny być niezabezpieczonymi hasłem plikami PDF.

W trybie lokalnym bez usług zewnętrznych kod testowy trafia do `.books/kod-pdf.txt`. W środowisku sklepu kod wysyła Resend. Testy dostępu uruchom poleceniem `npm run test:backend`.

## Przed przełączeniem

1. Sprawdź projekt docelowy i gałąź przed każdym wdrożeniem. Nie umieszczaj kluczy w repozytorium.
2. Sprawdź ustawienia Production według `.env.example`. Ustaw `NEXT_PUBLIC_APP_URL=https://www.szczyptaciepla.pl` i użyj wyłącznie kluczy projektu Supabase `sukpvedfpgylfqpegwhd`. Publiczny kontakt i Reply-To pobieramy z `STORE_CONTACT_EMAIL`. Prywatny adres do powiadomień o sprzedaży ustaw w `SALES_NOTIFICATION_EMAIL`. Zmienna `ORDER_NOTIFICATION_EMAIL` pozostaje adresem alertów i adresem zapasowym dla sprzedaży.
3. Zweryfikuj domenę w Resend i przygotuj klucze Stripe oraz podpis webhooka dla `https://www.szczyptaciepla.pl/api/stripe/webhook`. Wyłącz marketing i sprawdź harmonogram w vercel.json. Przetestuj zakup i pobranie PDF na danych testowych.
4. Po zgodzie na publikację sprawdź wdrożenie i przypisz domeny do właściwej wersji sklepu. W Vercel ustaw przekierowanie 308 z domeny głównej na www. Sprawdź, co ma zostać pod starymi adresami Pawly, zanim zmienisz produkcję.

## DNS w OVH

Ponownie sprawdź zalecenia Vercel dla wybranego projektu przed zmianą. Odczyt z 21 grudnia 2026 dla obecnego projektu wskazał poniższe wartości.

| Nazwa | Typ | Docelowa wartość |
| --- | --- | --- |
| szczyptaciepla.pl | A | 216.198.79.1 |
| www | CNAME | e945c7d8adb0be87.vercel-dns-017.com. |

Przy przełączeniu zastąp adres parkingowy 213.186.33.5. Usuń przekierowania parkingowe OVH powiązane z TXT `1|www.szczyptaciepla.pl` i `3|welcome`. Przed utworzeniem CNAME usuń kolidujący A i TXT wyłącznie dla www. Zachowaj rekordy MX, SPF, pozostałe wpisy pocztowe, DNSSEC i serwery nazw OVH.

Po zmianie sprawdź HTTPS dla obu adresów, przekierowanie na www, CMS, koszyk i dostarczenie linku po płatności. W razie problemów przywróć poprzednie wdrożenie wraz z właściwymi domenami i konfiguracją.

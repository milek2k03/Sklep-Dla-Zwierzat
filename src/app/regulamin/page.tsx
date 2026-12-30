import { contactAddressEmail } from "@/lib/local-books";
export const dynamic = "force-dynamic";
import type { Metadata } from "next";
import { storeBrandName } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Regulamin | ${storeBrandName}`,
};

const storePhone = process.env.STORE_PHONE ?? "+48 531 353 773";

const sellerName = "Miłosz Czech";
const sellerAddressLines = ["ul. Żwirowa 24h", "86-070 Czarże", "Polska"];

export default async function TermsPage() {
  const storeEmail = await contactAddressEmail();
  const sections = [
    {
      title: "1. Dane sprzedawcy i kontakt",
      content: [
        `Sklep internetowy ${storeBrandName} działa pod adresem tej strony i prowadzi sprzedaż cyfrowych e-booków kulinarnych w formacie PDF.`,
        `Sprzedawca i właściciel sklepu: ${sellerName}.`,
        "Sprzedaż jest prowadzona w ramach działalności nierejestrowanej, o której mowa w art. 5 ustawy Prawo przedsiębiorców. Sprzedawca monitoruje limit przychodów dla tej formy sprzedaży i w razie utraty warunków będzie działać zgodnie z obowiązującymi przepisami.",
        `Adres do korespondencji, zwrotów i reklamacji: ${sellerAddressLines.join(", ")}.`,
        `Kontakt e-mail: ${storeEmail}.`,
        `Telefon kontaktowy: ${storePhone}.`,
      ],
    },
    {
      title: "2. Składanie zamówień",
      content: [
        "Zamówienia są składane przez koszyk i formularz zamówienia dostępny w sklepie.",
        "Klient wybiera e-booki, podaje imię i nazwisko oraz adres e-mail do realizacji zamówienia.",
        "Przed przejściem do płatności klient widzi podsumowanie koszyka, rabat, jeżeli został zastosowany, oraz łączną kwotę do zapłaty.",
        "Zamówienie zostaje zapisane w systemie po przejściu do płatności. Status zamówienia można sprawdzić na stronie Status zamówienia po podaniu numeru zamówienia i adresu e-mail.",
      ],
    },
    {
      title: "3. Ceny, rabaty i dostępność produktów",
      content: [
        "Ceny produktów są podane w złotych polskich i obejmują należne podatki, jeżeli mają zastosowanie.",
        "Sklep może udostępniać kody rabatowe dla całego koszyka, wybranych kategorii albo pojedynczych produktów.",

        "Jeżeli mimo zabezpieczeń produkt okaże się niedostępny, sklep skontaktuje się z klientem w celu anulowania zamówienia, zwrotu płatności albo ustalenia innego rozwiązania.",
      ],
    },
    {
      title: "4. Płatności",
      content: [
        "Płatności online są obsługiwane przez Stripe. Dostępne metody płatności zależą od konfiguracji Stripe i mogą obejmować między innymi kartę, BLIK, PayPal lub inne metody pokazane w oknie płatności.",
        "Sklep nie przechowuje pełnych danych kart płatniczych. Obsługa płatności odbywa się po stronie operatora płatności.",
        "Zamówienie otrzymuje status opłacone po potwierdzeniu płatności przez Stripe.",
        "Zwroty płatności są wykonywane przez Stripe, co do zasady tą samą metodą, którą opłacono zamówienie.",
      ],
    },
    {
      title: "5. Dostęp do plików",
      content: [
        "Po potwierdzeniu płatności wysyłamy każdy e-book w osobnej wiadomości z załącznikiem PDF na adres podany przy zakupie. Jeśli pliki są za duże lub załączenie ich nie jest możliwe, wysyłamy linki do pobrania. Pliki można też pobrać na stronie potwierdzenia i w sekcji Moje e-booki. Pobranie przez stronę wymaga kodu e-mail ważnego 10 minut. Możesz zapamiętać przeglądarkę na 30 dni. Każda strona PDF zawiera adres e-mail kupującego.",
        "Do korzystania z e-booka potrzebujesz czytnika PDF.",
      ],
    },
    {
      title: "6. Status zamówienia",
      content: [
        "Klient może sprawdzić status zamówienia na stronie Status zamówienia, podając numer zamówienia i adres e-mail użyty przy zakupie.",
        "Na stronie statusu widoczne są informacje o płatności, dostępie do PDF, produktach oraz zgłoszonych zwrotach, reklamacjach lub wymianach.",
        "Dostęp do statusu jest zabezpieczony przez wymaganie zgodności numeru zamówienia i adresu e-mail.",
      ],
    },
    {
      title: "7. Odstąpienie od umowy i zwrot produktów",
      content: [
        `Oświadczenie o odstąpieniu od umowy możesz wysłać na adres ${storeEmail} lub pocztą na adres sprzedawcy. Podaj datę zakupu, tytuł e-booka i dane pozwalające odszukać zamówienie.`,
        "Przykładowa treść wiadomości „Odstępuję od umowy o dostarczenie e-booka [tytuł], zawartej [data]. Numer zamówienia [numer]. Imię i nazwisko [dane]”.",
      ],
    },
    {
      title: "8. Problemy z pobieraniem",
      content: [
        "Jeśli plik nie otwiera się, napisz do nas i podaj numer zamówienia.",
      ],
    },
    {
      title: "9. Reklamacje i wymiany",
      content: [
        "Klient ma prawo złożyć reklamację, jeżeli produkt jest niezgodny z umową.",
        "Reklamację lub wymianę można zgłosić przez stronę Status zamówienia, wybierając typ sprawy, produkty, ilości i opis problemu.",
        "Sklep rozpatruje reklamację w terminie 14 dni od jej otrzymania. Brak odpowiedzi w tym terminie oznacza uznanie reklamacji w zakresie przewidzianym przepisami.",
        "W ramach reklamacji sklep może, zależnie od sytuacji i przepisów, zaproponować naprawę, wymianę, obniżenie ceny albo zwrot środków.",
      ],
    },
    {
      title: "10. Anulowanie zamówienia i zwroty środków",
      content: [
        "Zamówienie może zostać anulowane przed udostępnieniem pliku, jeżeli pozwala na to jego status i obsługa zamówienia.",
        "W przypadku anulowania opłaconego zamówienia sklep zleca zwrot płatności przez Stripe.",
        "Przy częściowych zwrotach lub reklamacjach kwota zwrotu dotyczy wybranych produktów.",
        "Czas zaksięgowania zwrotu zależy od operatora płatności, banku lub metody płatności.",
      ],
    },
    {
      title: "11. Dane osobowe",
      content: [
        "Dane klienta są przetwarzane w celu obsługi zamówienia, płatności, udostępnienia PDF, kontaktu, zwrotów, reklamacji i obowiązków prawnych sprzedawcy.",
        `Administratorem danych osobowych jest ${sellerName}, prowadzący sprzedaż w ramach działalności nierejestrowanej.`,
        "Szczegóły dotyczące przetwarzania danych osobowych znajdują się w Polityce prywatności.",
      ],
    },
    {
      title: "12. Postanowienia końcowe",
      content: [
        "Regulamin obowiązuje od dnia publikacji na stronie sklepu.",
        "Zmiany regulaminu nie naruszają praw nabytych klientów, którzy złożyli zamówienie przed zmianą regulaminu.",
        "W sprawach nieuregulowanych regulaminem stosuje się przepisy prawa polskiego, w szczególności przepisy dotyczące praw konsumenta.",
        "W razie zmiany formy sprzedaży, operatorów usług, metod udostępnienia PDF lub zakresu przetwarzanych danych regulamin zostanie odpowiednio zaktualizowany.",
      ],
    },
  ];

  return (
    <section className="wrap paper narrow legal">
      <p className="text-sm font-semibold uppercase tracking-wide text-[#b65320]">
        Regulamin
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#1f1f1f]">
        Regulamin sklepu {storeBrandName}
      </h1>
      <p className="mt-4 max-w-3xl text-sm leading-6 text-[#6d675f]">
        Dokument opisuje aktualny proces sklepu: koszyk, płatność online,
        pobieranie plików PDF, status zamówienia oraz obsługę zwrotów,
        reklamacji i wymian.
      </p>

      <div className="mt-8 rounded-lg border border-[#e9dcc8] bg-[#fffaf2] p-5 text-sm leading-6 text-[#5f5a52]">
        Sprzedaż jest prowadzona przez osobę fizyczną w ramach działalności
        nierejestrowanej. Jeżeli forma sprzedaży zmieni się na działalność
        gospodarczą, dane sprzedawcy zostaną uzupełnione o właściwe dane
        rejestrowe.
      </div>

      <div className="mt-6 space-y-4">
        {sections.map((section) => (
          <article
            className="rounded-lg border border-[#eee7db] bg-white p-6 shadow-sm"
            key={section.title}
          >
            <h2 className="text-lg font-semibold text-[#1f1f1f]">
              {section.title}
            </h2>
            <div className="mt-4 space-y-3 text-sm leading-7 text-[#5f5a52]">
              {section.content.map((paragraph, index) => (
                <p key={`${section.title}-${index}`}>{paragraph}</p>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

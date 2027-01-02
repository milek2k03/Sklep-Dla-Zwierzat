"use client";
import { BundlePanel } from "./BundlePanel";
import { bundleDiscount, bundleOffers } from "@/lib/bundles";
import { canBuyBook, previewBook } from "@/lib/inventory";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { formatPrice } from "@/lib/format";
import {
  trackConversionEvent,
  getConversionIdentity,
} from "@/lib/conversion-client";
import { selectedSlugs, useCartStore, useCartHydrated } from "@/lib/cart-store";
import { Cover, ProductCard } from "./ProductCard";
import type { Product } from "@/types/product";
// Keep contact fields in this tab only during client-side navigation.
const contact = { fullName: "", email: "" };
let expiry: ReturnType<typeof setTimeout> | undefined;
function forgetContact() {
  clearTimeout(expiry);
  contact.fullName = contact.email = "";
}
function rememberContact(event: React.ChangeEvent<HTMLInputElement>) {
  const { name, value } = event.currentTarget;
  if (name !== "email" && name !== "fullName") return;
  contact[name] = value;
  clearTimeout(expiry);
  expiry = setTimeout(forgetContact, 15 * 60 * 1000);
}
export function CartView({
  books,
  checkout = false,
  preview = false,
}: {
  books: Product[];
  checkout?: boolean;
  preview?: boolean;
}) {
  const ready = useCartHydrated(),
    cart = useCartStore(),
    [hasCode, setHasCode] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const slugs = selectedSlugs(
    books.map((b) => b.slug),
    cart.items,
  );
  const selected = books.filter((b) => slugs.has(b.slug));
  const savings = bundleDiscount(selected);
  const offers = bundleOffers(books, selected).filter(
    (o) =>
      o.missing.length &&
      (!selected.length || o.missing.length < o.books.length),
  );
  const suggestions = books.filter(
    (b) => !selected.includes(b) && !offers.some((o) => o.books.includes(b)),
  );
  const dryRun = preview && selected.some(previewBook);
  const [checked, setChecked] = useState("");
  const selection = selected.map((b) => b.slug).join(",");
  const total =
    selected.reduce((sum, b) => sum + Math.round(b.price * 100), 0) / 100 -
    savings;
  useEffect(() => {
    if (ready && !selected.length) forgetContact();
  }, [ready, selected.length]);
  const tracked = useRef(false);
  useEffect(() => {
    if (ready && checkout && selected.length && !tracked.current) {
      tracked.current = true;
      trackConversionEvent({
        eventType: "checkout_started",
        quantity: selected.length,
        amount: total,
      });
    }
  }, [ready, checkout, selected.length, total]);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (dryRun) {
      setChecked(selection);
      return;
    }
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(data),
          expectedTotal: Math.round(total * 100),
          termsAccepted: data.has("termsAccepted"),
          marketingConsent: data.has("marketingConsent"),
          conversion: getConversionIdentity(),
          items: selected.map((b) => ({ slug: b.slug, quantity: 1 })),
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.checkoutUrl)
        throw Error(result.message || "Nie udało się rozpocząć płatności.");
      forgetContact();
      location.assign(result.checkoutUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Spróbuj ponownie.");
      setBusy(false);
    }
  }
  return (
    <section
      className={
        checkout
          ? "wrap paper narrow basket checkout-page"
          : "wrap paper narrow basket"
      }
    >
      <h1>{checkout ? "Zamówienie" : "Twój koszyk"}</h1>
      {!ready ? (
        <p>Wczytywanie…</p>
      ) : !selected.length ? (
        <>
          <p>Twój koszyk jest pusty.</p>
          <Link className="cta" href="/#ebooki">
            Zobacz e-booki
          </Link>
        </>
      ) : (
        <>
          <div className="box cart-summary">
            {selected.map((b) => (
              <div key={b.slug} className="row basket-item">
                <Cover book={b} />
                <Link href={"/produkt/" + b.slug}>{b.name} · PDF</Link>
                <strong>
                  {previewBook(b) ? "Cena do ustalenia" : formatPrice(b.price)}
                </strong>
                <button
                  aria-label={"Usuń " + b.name}
                  onClick={() => cart.removeItem(b.slug)}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <hr />
            {savings > 0 && (
              <div className="row cart-saving" role="status">
                <span>Oszczędzasz w pakiecie</span>
                <strong>−{formatPrice(savings)}</strong>
              </div>
            )}
            <div className="row">
              <strong>Razem</strong>
              <strong>
                {dryRun ? "Cena do ustalenia" : formatPrice(total)}
              </strong>
            </div>
            <p>
              Po płatności wyślemy każdy PDF w osobnym mailu. Duże pliki
              udostępnimy przez link.
            </p>
          </div>
          {selected.some((b) => !canBuyBook(b) && !previewBook(b)) ? (
            <p>Usuń niedostępne pozycje, aby kontynuować.</p>
          ) : !dryRun && Math.round(total * 100) < 200 ? (
            <div className="box" role="status">
              <p>
                Minimalna płatność to 2 zł. Dodaj jeszcze jeden e-book, aby
                przejść do płatności.
              </p>
              <Link className="cta" href="/#ebooki">
                Wybierz drugi e-book
              </Link>
            </div>
          ) : checkout ? (
            dryRun && checked === selection ? (
              <div role="status" className="box">
                <h2>Podgląd zamówienia</h2>
                <p>
                  Formularz wypełniono poprawnie. Ceny czekają na zatwierdzenie.
                  Nie zapisano zamówienia, nie pobrano pieniędzy i nie wysłano
                  plików.
                </p>
                <Link className="cta" href="/#ebooki">
                  Wróć do e-booków
                </Link>
              </div>
            ) : (
              <form onSubmit={submit} className="checkout-fields">
                {!preview && (
                  <p className="payment-note">
                    Płatność przez Stripe. Wybierz BLIK, kartę lub Apple Pay na
                    obsługiwanym urządzeniu.
                  </p>
                )}
                <label>
                  Imię i nazwisko
                  <input
                    autoComplete="name"
                    name="fullName"
                    defaultValue={contact.fullName}
                    onChange={rememberContact}
                    minLength={3}
                    required
                  />
                </label>
                <label>
                  Adres e-mail do wysyłki PDF
                  <input
                    type="email"
                    name="email"
                    defaultValue={contact.email}
                    onChange={rememberContact}
                    autoComplete="email"
                    required
                  />
                </label>
                {savings > 0 && (
                  <p>Rabatu za pakiet nie łączymy z kodami rabatowymi.</p>
                )}
                {!dryRun &&
                  !savings &&
                  !selected.some((b) => b.rankedPrice) && (
                    <details>
                      <summary>Mam kod rabatowy</summary>
                      <label>
                        Kod rabatowy
                        <input
                          autoCapitalize="characters"
                          autoComplete="off"
                          name="discountCode"
                          onChange={(e) => setHasCode(!!e.target.value.trim())}
                          maxLength={40}
                        />
                      </label>
                    </details>
                  )}
                <p>
                  Na każdej stronie PDF umieścimy adres e-mail podany przy
                  zakupie. Kod dostępu jest potrzebny tylko do pobierania przez
                  stronę.
                </p>
                <CheckoutConsents />
                <p>
                  <Link
                    href="/polityka-prywatnosci"
                    target="_blank"
                    rel="noopener"
                  >
                    Polityka prywatności
                  </Link>
                </p>
                {preview && (
                  <p>
                    Podgląd lokalny. Płatności i wysyłka wiadomości są
                    wyłączone.
                  </p>
                )}
                <button disabled={busy} className="cta disabled:opacity-60">
                  {busy
                    ? "Przekierowanie…"
                    : dryRun
                      ? "Sprawdź formularz"
                      : preview
                        ? "Złóż zamówienie testowe"
                        : hasCode && !savings
                          ? "Zamawiam i płacę"
                          : "Zamawiam i płacę " + formatPrice(total)}
                </button>
                {error && <p role="alert">{error}</p>}
              </form>
            )
          ) : (
            <Link href="/zamowienie" prefetch={true} className="cta">
              Do zamówienia · {formatPrice(total)}
            </Link>
          )}
          {!checkout &&
            offers.map((o) => <BundlePanel key={o.books[0].slug} offer={o} />)}
        </>
      )}
      {ready &&
        !checkout &&
        !selected.length &&
        offers.map((o) => <BundlePanel key={o.books[0].slug} offer={o} />)}
      {!checkout && suggestions.length > 0 && (
        <>
          <h3>Odkryj serię</h3>
          <div className="shelf">
            {suggestions.map((b) => (
              <ProductCard key={b.slug} book={b} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function CheckoutConsents() {
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const all = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (all.current) all.current.indeterminate = terms !== marketing;
  }, [terms, marketing]);

  return (
    <fieldset className="checkout-consents">
      <legend className="sr-only">Zgody przy zamówieniu</legend>
      <label className="consent-all">
        <input
          ref={all}
          type="checkbox"
          checked={terms && marketing}
          onChange={(event) => {
            setTerms(event.target.checked);
            setMarketing(event.target.checked);
          }}
        />
        <span>
          <strong>Zaznacz wszystko</strong>
          Akceptuję regulamin i chcę otrzymywać opcjonalne e-maile o nowościach
          i promocjach.
        </span>
      </label>
      <label>
        <input
          name="termsAccepted"
          type="checkbox"
          required
          checked={terms}
          onChange={(event) => setTerms(event.target.checked)}
        />
        <span>
          Akceptuję{" "}
          <Link href="/regulamin" target="_blank" rel="noopener">
            regulamin
          </Link>{" "}
          i proszę o dostęp do PDF po opłaceniu zamówienia.
        </span>
      </label>
      <label>
        <input
          name="marketingConsent"
          type="checkbox"
          checked={marketing}
          onChange={(event) => setMarketing(event.target.checked)}
        />
        <span>
          Chcę otrzymywać e-maile o nowych e-bookach i promocjach Szczypty
          Ciepła (opcjonalnie). Zgodę mogę wycofać w każdej chwili, pisząc do
          sklepu.
        </span>
      </label>
    </fieldset>
  );
}

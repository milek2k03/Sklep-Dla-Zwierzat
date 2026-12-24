"use client";
import { canBuyBook } from "@/lib/inventory";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { formatPrice } from "@/lib/format";
import {
  trackConversionEvent,
  getConversionIdentity,
} from "@/lib/conversion-client";
import { useCartStore, useCartHydrated } from "@/lib/cart-store";
import { Cover, ProductCard } from "./ProductCard";
import type { Product } from "@/types/product";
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
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const selected = books.filter((b) =>
    cart.items.some((i) => i.product.slug === b.slug),
  );
  const suggestions = books.filter((b) => !selected.includes(b));
  const total = selected.reduce((sum, b) => sum + b.price, 0);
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
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(data),
          termsAccepted: data.has("termsAccepted"),
          marketingConsent: data.has("marketingConsent"),
          conversion: getConversionIdentity(),
          items: selected.map((b) => ({ slug: b.slug, quantity: 1 })),
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.checkoutUrl)
        throw Error(result.message || "Nie udało się rozpocząć płatności.");
      location.assign(result.checkoutUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Spróbuj ponownie.");
      setBusy(false);
    }
  }
  return (
    <section className="wrap paper narrow basket">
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
          <div className="box">
            {selected.map((b) => (
              <div key={b.slug} className="row basket-item">
                <Cover book={b} />
                <Link href={"/produkt/" + b.slug}>{b.name} · PDF</Link>
                <strong>{formatPrice(b.price)}</strong>
                <button
                  aria-label={"Usuń " + b.name}
                  onClick={() => cart.removeItem(b.slug)}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <hr />
            <div className="row">
              <strong>Razem</strong>
              <strong>{formatPrice(total)}</strong>
            </div>
            <p>
              Po płatności wyślemy PDF w załączniku e-mail. Przy większych
              zamówieniach otrzymasz linki do pobrania.
            </p>
          </div>
          {selected.some((b) => !canBuyBook(b)) ? (
            <p>Usuń niedostępne pozycje, aby kontynuować.</p>
          ) : checkout ? (
            <form onSubmit={submit} className="checkout-fields">
              <label>
                Imię i nazwisko
                <input
                  autoComplete="name"
                  name="fullName"
                  minLength={3}
                  required
                />
              </label>
              <label>
                E-mail do pobrania e-booków
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Kod rabatowy (opcjonalnie)
                <input
                  autoCapitalize="characters"
                  autoComplete="off"
                  name="discountCode"
                  maxLength={40}
                />
              </label>
              <p>
                Na każdej stronie PDF umieścimy adres e-mail podany przy
                zakupie. Kod dostępu jest potrzebny tylko do pobierania przez
                stronę.
              </p>
              <label>
                <input name="termsAccepted" type="checkbox" required />{" "}
                Akceptuję <Link href="/regulamin">regulamin</Link> i proszę o
                dostęp do PDF po opłaceniu zamówienia.
              </label>
              <label>
                <input name="marketingConsent" type="checkbox" /> Chcę
                otrzymywać od Szczypty Ciepła na podany adres e-mail wiadomości
                o produktach i promocjach. Zgoda jest opcjonalna, można ją
                wycofać w każdej chwili, pisząc na adres kontaktowy sklepu.
                Zakup nie wymaga tej zgody.
              </label>
              <p>
                <Link href="/polityka-prywatnosci">Polityka prywatności</Link>
              </p>
              {preview && (
                <p>
                  Podgląd lokalny. Płatności i wysyłka wiadomości są wyłączone.
                </p>
              )}
              <button disabled={busy} className="cta disabled:opacity-60">
                {busy
                  ? "Przekierowanie…"
                  : preview
                    ? "Złóż zamówienie testowe"
                    : "Zamawiam i płacę"}
              </button>
              {error && <p role="alert">{error}</p>}
            </form>
          ) : (
            <Link href="/zamowienie" className="cta">
              Przejdź do zamówienia
            </Link>
          )}
        </>
      )}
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

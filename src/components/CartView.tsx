"use client";
import { BundlePanel } from "./BundlePanel";
import { bundleDiscount, bundleOffers } from "@/lib/bundles";
import { canBuyBook, previewBook } from "@/lib/inventory";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Trash2, X } from "lucide-react";
import { formatPrice } from "@/lib/format";
import {
  trackConversionEvent,
  getConversionIdentity,
} from "@/lib/conversion-client";
import {
  useBundlePrompt,
  useCartStore,
  useCartHydrated,
} from "@/lib/cart-store";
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
  const savings = bundleDiscount(selected);
  const offers = bundleOffers(books, selected).filter(
    (o) =>
      o.missing.length &&
      (!selected.length || o.missing.length < o.books.length),
  );
  const prompt = useRef<HTMLDialogElement>(null);
  const pending = useBundlePrompt((s) => s.pending);
  useEffect(() => {
    if (!ready || checkout || !pending) return;
    useBundlePrompt.setState({ pending: false });
    prompt.current?.showModal();
  }, [ready, checkout, pending]);
  const suggestions = books.filter(
    (b) => !selected.includes(b) && !offers.some((o) => o.books.includes(b)),
  );
  const dryRun = preview && selected.some(previewBook);
  const [checked, setChecked] = useState("");
  const selection = selected.map((b) => b.slug).join(",");
  const total =
    selected.reduce((sum, b) => sum + Math.round(b.price * 100), 0) / 100 -
    savings;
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
      {ready && !checkout && offers[0] && (
        <dialog
          ref={prompt}
          className="bundle-popup"
          aria-label="Propozycja pakietu e-booków"
          onClick={(e) => {
            if (e.target === e.currentTarget) e.currentTarget.close();
          }}
        >
          <div>
            <button
              type="button"
              className="bundle-close"
              aria-label="Zamknij"
              onClick={() => prompt.current?.close()}
            >
              <X size={22} />
            </button>
            <BundlePanel
              offer={offers[0]}
              onAdded={() => prompt.current?.close()}
            />
            <button
              type="button"
              className="bundle-skip"
              onClick={() => prompt.current?.close()}
            >
              Przejdź do koszyka bez pakietu
            </button>
          </div>
        </dialog>
      )}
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
              <div className="row" role="status">
                <span>Rabat za pakiet</span>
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
              Po płatności wyślemy PDF w załączniku e-mail. Przy większych
              zamówieniach otrzymasz linki do pobrania.
            </p>
          </div>
          {!checkout &&
            offers.map((o) => <BundlePanel key={o.title} offer={o} />)}
          {selected.some((b) => !canBuyBook(b) && !previewBook(b)) ? (
            <p>Usuń niedostępne pozycje, aby kontynuować.</p>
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
                {savings > 0 && (
                  <p>Rabatu za pakiet nie łączymy z kodami rabatowymi.</p>
                )}
                {!dryRun && !savings && (
                  <label>
                    Kod rabatowy (opcjonalnie)
                    <input
                      autoCapitalize="characters"
                      autoComplete="off"
                      name="discountCode"
                      maxLength={40}
                    />
                  </label>
                )}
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
                  otrzymywać od Szczypty Ciepła na podany adres e-mail
                  wiadomości o produktach i promocjach. Zgoda jest opcjonalna,
                  można ją wycofać w każdej chwili, pisząc na adres kontaktowy
                  sklepu. Zakup nie wymaga tej zgody.
                </label>
                <p>
                  <Link href="/polityka-prywatnosci">Polityka prywatności</Link>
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
                        : "Zamawiam i płacę"}
                </button>
                {error && <p role="alert">{error}</p>}
              </form>
            )
          ) : (
            <Link href="/zamowienie" className="cta">
              Przejdź do zamówienia
            </Link>
          )}
        </>
      )}
      {ready &&
        !checkout &&
        !selected.length &&
        offers.map((o) => <BundlePanel key={o.title} offer={o} />)}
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

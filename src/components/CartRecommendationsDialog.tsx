"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { trackConversionEvent } from "@/lib/conversion-client";
import Link from "next/link";
import { X, Plus, ShoppingBag, ArrowRight } from "lucide-react";
import { useBundlePrompt, useCartStore } from "@/lib/cart-store";
import { formatPrice } from "@/lib/format";
import { bundleOffers, bundleDiscount } from "@/lib/bundles";
import type { Product } from "@/types/product";
import { Cover } from "./ProductCard";

export function CartRecommendationsDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const [books, setBooks] = useState<Product[] | null>(null);
  const cart = useCartStore();
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/products/recommendations", { signal: abort.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then(setBooks)
      .catch(() => {
        if (!abort.signal.aborted) setBooks([]);
      });
    return () => {
      abort.abort();
    };
  }, []);
  const selected = (books ?? []).filter((b) =>
    cart.items.some((i) => i.product.slug === b.slug),
  );
  const offer = bundleOffers(books ?? [], selected).find(
    (o) =>
      o.missing.length &&
      (!selected.length || o.missing.length < o.books.length),
  );
  const suggestions = Array.from(
    new Set([
      ...(offer?.missing ?? []),
      ...(books ?? []).filter((b) => !selected.includes(b)),
    ]),
  ).slice(0, 6);
  const saved = bundleDiscount(selected);
  const router = useRouter();
  const loaded = books !== null;
  const hasSuggestions = suggestions.length > 0;
  useEffect(() => {
    if (!loaded) return;
    if (hasSuggestions) {
      ref.current?.showModal();
      return;
    }
    useBundlePrompt.setState({ pending: false });
    router.push("/koszyk");
  }, [loaded, hasSuggestions, router]);

  if (!hasSuggestions) return null;
  function addBooks(group: Product[], bundle = false) {
    for (const book of group) {
      cart.addItem(book, 1);
      trackConversionEvent({
        eventType: "add_to_cart",
        productSlug: book.slug,
        productName: book.name,
        quantity: 1,
        amount: book.price,
        metadata: { source: bundle ? "popup_bundle" : "popup_single" },
      });
    }
  }
  function close() {
    ref.current?.close();
  }
  return (
    <dialog
      className="bundle-popup"
      ref={ref}
      aria-labelledby="recommend-title"
      onClose={() => useBundlePrompt.setState({ pending: false })}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="rec-shell">
        <div className="rec-heading">
          <div>
            <strong>Do Twojego koszyka</strong>
            <h2 id="recommend-title">Może spodoba Ci się też</h2>
          </div>
          <button aria-label="Zamknij" onClick={close}>
            <X />
          </button>
        </div>
        <div className="rec-body">
          <div className="rec-grid">
            {suggestions.map((b) => (
              <article key={b.slug}>
                <Cover book={b} />
                <div>
                  <small>
                    {b.edition
                      ? "Tom " + String(b.edition.volume).padStart(2, "0")
                      : "E-book"}{" "}
                    · PDF
                  </small>
                  <h3>{b.name}</h3>
                  <div className="rec-actions">
                    <b>
                      {offer?.missing.length === 1 && offer.missing[0] === b
                        ? "Dopłata " + formatPrice(offer.extra / 100)
                        : formatPrice(b.price)}
                    </b>
                    <button
                      aria-label={"Dodaj " + b.name}
                      onClick={() => addBooks([b])}
                    >
                      <Plus size={17} />
                      Dodaj
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div aria-live="polite">
            {offer ? (
              <div className="rec-deal">
                <div>
                  <b>
                    {offer.title} · {formatPrice(offer.price / 100)}
                  </b>
                  <br />
                  Oszczędzasz {formatPrice(offer.saving / 100)} przy zakupie
                  kompletu.
                </div>
                <button onClick={() => addBooks(offer.missing, true)}>
                  {selected.length ? "Uzupełnij pakiet" : "Dodaj pakiet"}
                  {offer.extra > 0
                    ? " za " + formatPrice(offer.extra / 100)
                    : ""}
                </button>
              </div>
            ) : saved > 0 ? (
              <p className="rec-deal">
                Pakiet w koszyku. Oszczędzasz {formatPrice(saved)}.
              </p>
            ) : null}
          </div>
        </div>
        <div className="rec-foot">
          <button onClick={close}>Kontynuuj zakupy</button>
          <Link href="/koszyk" onClick={close}>
            <ShoppingBag size={18} />
            Przejdź do koszyka <ArrowRight size={18} />
          </Link>
        </div>
      </div>
    </dialog>
  );
}

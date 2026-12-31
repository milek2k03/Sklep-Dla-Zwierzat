"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { trackConversionEvent } from "@/lib/conversion-client";
import Link from "next/link";
import { X, Plus, ShoppingBag, ArrowRight } from "lucide-react";
import { useBundlePrompt, useCartStore } from "@/lib/cart-store";
import { formatPrice } from "@/lib/format";
import { bundleOffers, bundleDiscount } from "@/lib/bundles";
import type { Product } from "@/types/product";
import { Cover } from "./ProductCard";

export function CartRecommendationsDialog({ books }: { books: Product[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const cart = useCartStore();
  const selected = books.filter((b) =>
    cart.items.some((i) => i.product.slug === b.slug),
  );
  const offer = bundleOffers(books, selected).find(
    (o) =>
      o.missing.length &&
      (!selected.length || o.missing.length < o.books.length),
  );
  const suggestions = Array.from(
    new Set([
      ...(offer?.missing ?? []),
      ...books.filter((b) => !selected.includes(b)),
    ]),
  ).slice(0, 6);
  const saved = bundleDiscount(selected);
  const total =
    selected.reduce((sum, book) => sum + Math.round(book.price * 100), 0) -
    Math.round(saved * 100);
  const belowMinimum = selected.length > 0 && total < 200;
  const router = useRouter();
  const hasSuggestions = suggestions.length > 0;
  useEffect(() => {
    if (hasSuggestions) {
      ref.current?.showModal();
      return;
    }
    useBundlePrompt.setState({ pending: false });
    router.push("/koszyk");
  }, [hasSuggestions, router]);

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
            <strong role="status">
              {selected.length
                ? "W koszyku: " +
                  selected.length +
                  " · " +
                  formatPrice(total / 100)
                : "Twój koszyk jest pusty"}
            </strong>
            <h2 id="recommend-title">
              {belowMinimum
                ? "Dobierz drugi e-book"
                : selected.length
                  ? "Może spodoba Ci się też"
                  : "Wybierz e-book"}
            </h2>
            {belowMinimum && <p>Minimalna płatność to 2 zł.</p>}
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
          {selected.length > 0 && (
            <Link
              className={belowMinimum ? "" : "rec-cart"}
              href="/koszyk"
              prefetch={true}
              onClick={close}
            >
              <ShoppingBag size={18} />
              Koszyk
            </Link>
          )}
          {total >= 200 && (
            <Link
              className="rec-checkout"
              href="/zamowienie"
              prefetch={true}
              onClick={close}
            >
              Do zamówienia <ArrowRight size={18} />
            </Link>
          )}
        </div>
      </div>
    </dialog>
  );
}

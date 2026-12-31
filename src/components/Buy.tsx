"use client";
import { requestBundlePrompt, useCartStore } from "@/lib/cart-store";
import { trackConversionEvent } from "@/lib/conversion-client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Product } from "@/types/product";
export function Buy({
  book,
  compact = false,
  card = false,
}: {
  book: Product;
  compact?: boolean;
  card?: boolean;
}) {
  const path = usePathname();
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (
      card ||
      compact ||
      !button.current ||
      !("IntersectionObserver" in window)
    )
      return;
    const bar = document.querySelector<HTMLElement>(".mobile-order");
    if (!bar) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        bar.style.visibility = entry.isIntersecting ? "hidden" : "visible";
      },
      { rootMargin: "0px 0px -80px 0px", threshold: 0.6 },
    );
    observer.observe(button.current);
    return () => observer.disconnect();
  }, [card, compact]);
  const cart = useCartStore();
  const added = cart.items.some((i) => i.product.slug === book.slug);
  return (
    <>
      {!compact && book.price > 0 && book.price < 2 && (
        <small className="minimum-note">
          Minimalna wartość zamówienia to 2 zł.
        </small>
      )}
      <button
        type="button"
        ref={button}
        className="cta"
        onClick={() => {
          if (added) {
            router.push("/koszyk");
            return;
          }
          if (cart.addItem(book, 1).added) {
            trackConversionEvent({
              eventType: "add_to_cart",
              productSlug: book.slug,
              productName: book.name,
              amount: book.price,
              quantity: 1,
            });
          }
          if (path === "/koszyk") window.scrollTo({ top: 0 });
          else requestBundlePrompt();
        }}
      >
        {added
          ? compact
            ? "Koszyk"
            : "Przejdź do koszyka"
          : compact
            ? "Dodaj"
            : "Dodaj do koszyka"}
      </button>
    </>
  );
}
